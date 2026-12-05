import json
import re
from functools import lru_cache
from math import isfinite

from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch, Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods, require_POST, require_GET

from accounts.models import GAME_MASTER_GROUP, CustomUser

from .character_sheet import serialize_character
from .models import Adventure, Character, Party, PartyPlayer
from .ship_story import SHIP_SCENES


SHIP_SLUG = "last-tide"
MAX_PLAYERS = 8


def problem(message, status=400):
    return JsonResponse({"error": message}, status=status)


def payload(request):
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def find_players(raw, gm):
    if not isinstance(raw, str) or len(raw) > 1500:
        raise ValueError("Укажите логины или ID игроков через запятую, пробел или новую строку.")
    identifiers = list(dict.fromkeys(re.split(r"[\s,;]+", raw.strip()))) if raw.strip() else []
    if len(identifiers) > MAX_PLAYERS:
        raise ValueError(f"В сессии может быть до {MAX_PLAYERS} игроков.")
    players = {}
    for identifier in identifiers:
        user = None
        if not identifier.startswith("#"):
            user = CustomUser.objects.filter(username=identifier, is_active=True).first()
        number = identifier.removeprefix("#")
        if user is None and re.fullmatch(r"[0-9]{1,18}", number):
            user = CustomUser.objects.filter(pk=int(number), is_active=True).first()
        if user is None:
            raise ValueError(f"Аккаунт «{identifier}» не найден.")
        if user.pk == gm.pk:
            raise ValueError("Ведущий уже подключён к сессии в своей роли.")
        players[user.pk] = user
    return list(players.values())


def room_summary(party, user):
    return {
        "code": str(party.invite_code),
        "name": party.name,
        "role": "gm" if party.gm_id == user.pk else "player",
        "durationHours": party.duration_hours,
        "gm": str(party.gm),
    }


STAGE_LAYOUTS = {"big-catfish": "tavern", "miran-harbor": "harbor", "lighthouse-interior": "lighthouse"}


def stage_position(player, location):
    x = getattr(player, f"{location}_x")
    z = getattr(player, f"{location}_z")
    if x is None or z is None:
        return None
    position = {"x": x, "z": z, "version": getattr(player, f"{location}_move")}
    if location == "lighthouse":
        position["floor"] = player.lighthouse_floor
    return position


@lru_cache(maxsize=len(STAGE_LAYOUTS))
def stage_layout(location):
    return json.loads((settings.BASE_DIR / f"frontend/src/{location}Layout.json").read_text(encoding="utf-8"))


def walkable_stage_point(location, x, z, floor=None):
    if any(type(value) not in (int, float) or abs(value) > 20 or not isfinite(value) for value in (x, z)):
        return False
    layout = stage_layout(location)
    if location == "lighthouse":
        floors = layout["floors"]
        if not isinstance(floor, str) or floor not in floors:
            return False
        layout = {**layout, **floors[floor]}
    left, right, back, front = layout["bounds"]
    clearance = layout["clearance"]
    if "radius" in layout and x * x + z * z > (layout["radius"] - clearance) ** 2:
        return False
    if any((x - circle["x"]) ** 2 + (z - circle["z"]) ** 2 < (circle["radius"] + clearance) ** 2
           for circle in layout.get("circles", ())):
        return False
    if "surfaces" in layout:
        for dx, dz in ((0, 0), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            px, pz = x + dx * clearance, z + dz * clearance
            if not any(
                x1 <= px <= x2 and z1 <= pz <= z2
                for x1, x2, z1, z2 in (surface["rect"] for surface in layout["surfaces"])
            ):
                return False
    return left <= x <= right and back <= z <= front and not any(
        x1 - clearance < x < x2 + clearance and z1 - clearance < z < z2 + clearance
        for obstacle in layout["obstacles"]
        for x1, x2, z1, z2 in (obstacle["rect"],)
    )


def room_data(party, user, *, private=False):
    data = room_summary(party, user)
    as_gm = data["role"] == "gm"
    data["scene"] = SHIP_SCENES[party.current_scene].public()
    if data["scene"].get("visual") == "lighthouse-interior":
        data["scene"]["singerRevealed"] = party.lighthouse_singer_revealed
    data["stageVersion"] = party.stage_version
    data["music"] = {"track": party.music_track, "volume": party.music_volume}
    data["effect"] = (
        {"id": party.stage_effect, "at": party.stage_effect_at.isoformat()}
        if party.stage_effect and party.stage_effect_at else None
    )
    data["players"] = []
    players = party.players.select_related("user").order_by("joined_at", "pk")
    names = Character.objects.only("name", "owner_id", "party_player_id").order_by("pk")
    players = players.prefetch_related(Prefetch("characters", queryset=names))
    for player in players:
        entry = {"id": player.user_id, "name": str(player.user)}
        if location := STAGE_LAYOUTS.get(data["scene"].get("visual")):
            entry["position"] = stage_position(player, location)
        if private and as_gm:
            entry["username"] = player.user.username
        character = next((item for item in player.characters.all() if item.owner_id == player.user_id), None)
        if character and character.name:
            entry["name"] = character.name
        data["players"].append(entry)
    if private and as_gm:
        data["currentScene"] = party.current_scene
        data["scenes"] = [
            {**scene.public(), "notes": scene.notes, "checks": scene.checks}
            for scene in SHIP_SCENES
        ]
    return data


@never_cache
@require_POST
def move_tavern_actor(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите, чтобы передвинуть героя.", 401)
    data = payload(request)
    x, z = data.get("x"), data.get("z")
    with transaction.atomic():
        party = ship_parties().select_for_update(of=("self",)).filter(invite_code=code).first()
        player_id = request.user.pk
        if party and party.gm_id == request.user.pk:
            player_id = data.get("playerId")
            if type(player_id) is not int or not 0 < player_id < 2 ** 63:
                return problem("Выберите фишку игрока.")
        player = PartyPlayer.objects.filter(party=party, user_id=player_id).first() if party else None
        if player is None:
            return problem("Эта фишка недоступна для аккаунта.", 404)
        visual = SHIP_SCENES[party.current_scene].visual
        location = STAGE_LAYOUTS.get(visual)
        if not location or data.get("visual", "big-catfish") != visual:
            return problem("Сейчас партия в другой локации.", 409)
        floor = data.get("floor")
        if not walkable_stage_point(location, x, z, floor):
            return problem("Выберите свободное место для фишки.", 400)
        if location == "lighthouse" and floor != player.lighthouse_floor:
            stairs = stage_layout(location)["floors"][player.lighthouse_floor]["circles"]
            if not any(circle.get("to") == floor for circle in stairs):
                return problem("Перейдите по лестнице на соседний этаж.", 400)
        x_field, z_field, moves_field = (f"{location}_{field}" for field in ("x", "z", "move"))
        setattr(player, x_field, x)
        setattr(player, z_field, z)
        setattr(player, moves_field, getattr(player, moves_field) + 1)
        fields = [x_field, z_field, moves_field]
        if location == "lighthouse":
            player.lighthouse_floor = floor
            fields.append("lighthouse_floor")
        player.save(update_fields=fields)
    return JsonResponse({"position": stage_position(player, location)})


def ship_parties():
    return Party.objects.filter(adventure__slug=SHIP_SLUG).select_related("gm")


@never_cache
@require_http_methods(["GET", "POST"])
def room_list(request):
    if not request.user.is_authenticated:
        return problem("Войдите в аккаунт, чтобы открыть сессии.", 401)
    can_host = request.user.groups.filter(name=GAME_MASTER_GROUP).exists()
    if request.method == "GET":
        rooms = ship_parties().filter(Q(gm=request.user) | Q(players__user=request.user)).distinct()
        return JsonResponse({
            "canHost": can_host,
            "rooms": [room_summary(party, request.user) for party in rooms.order_by("-created_at")],
        })
    if not can_host:
        return problem("Создавать сессии могут ведущие.", 403)
    data = payload(request)
    name = data.get("name")
    hours = data.get("durationHours")
    if not isinstance(name, str) or not 0 < len(name.strip()) <= 120:
        return problem("Введите название сессии длиной до 120 символов.")
    if type(hours) is not int or hours not in (3, 5):
        return problem("Выберите длительность 3 или 5 часов.")
    try:
        players = find_players(data.get("playerIdentifiers", ""), request.user)
    except ValueError as error:
        return problem(str(error))
    adventure = Adventure.objects.get(slug=SHIP_SLUG)
    with transaction.atomic():
        party = Party.objects.create(adventure=adventure, gm=request.user, name=name.strip(), duration_hours=hours)
        for user in players:
            party.join(user)
    return JsonResponse(room_data(party, request.user), status=201)


@never_cache
@require_GET
def room_detail(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите в аккаунт, чтобы открыть сессию.", 401)
    party = ship_parties().filter(Q(gm=request.user) | Q(players__user=request.user), invite_code=code).distinct().first()
    if party is None:
        return problem("Сессия недоступна для этого аккаунта.", 404)
    return JsonResponse(room_data(party, request.user))


@never_cache
@require_GET
def control_detail(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите под аккаунтом ведущего.", 401)
    party = ship_parties().filter(invite_code=code, gm=request.user).first()
    if party is None:
        return problem("Пульт доступен только ведущему этой сессии.", 404)
    return JsonResponse(room_data(party, request.user, private=True))


@lru_cache(maxsize=1)
def stage_media_options():
    data = json.loads((settings.BASE_DIR / "frontend/src/sessionMedia.json").read_text(encoding="utf-8"))
    return {group: {item["id"] for item in records} for group, records in data.items()}


@never_cache
@require_POST
def set_stage_media(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите под аккаунтом ведущего.", 401)
    data = payload(request)
    with transaction.atomic():
        party = ship_parties().select_for_update(of=("self",)).filter(invite_code=code, gm=request.user).first()
        if party is None:
            return problem("Пульт доступен только ведущему этой сессии.", 404)
        options = stage_media_options()
        if set(data) == {"track"} and isinstance(data["track"], str) and (not data["track"] or data["track"] in options["tracks"]):
            party.music_track = data["track"]
            fields = ["music_track"]
        elif set(data) == {"volume"} and type(data["volume"]) is int and 0 <= data["volume"] <= 100:
            party.music_volume = data["volume"]
            fields = ["music_volume"]
        elif set(data) == {"effect"} and isinstance(data["effect"], str) and data["effect"] in options["effects"]:
            party.stage_effect = data["effect"]
            party.stage_effect_at = timezone.now()
            fields = ["stage_effect", "stage_effect_at"]
        else:
            return problem("Выберите доступную музыку, громкость или эффект.")
        party.stage_version += 1
        party.save(update_fields=[*fields, "stage_version"])
    return JsonResponse(room_data(party, request.user, private=True))


@never_cache
@require_POST
def add_players(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите в аккаунт, чтобы открыть сессию.", 401)
    with transaction.atomic():
        party = ship_parties().select_for_update(of=("self",)).filter(invite_code=code, gm=request.user).first()
        if party is None:
            return problem("Сессия недоступна для этого аккаунта.", 404)
        try:
            players = find_players(payload(request).get("playerIdentifiers"), request.user)
        except ValueError as error:
            return problem(str(error))
        existing = set(party.players.values_list("user_id", flat=True))
        if len(existing.union(user.pk for user in players)) > MAX_PLAYERS:
            return problem(f"В сессии может быть до {MAX_PLAYERS} игроков.")
        for user in players:
            if user.pk not in existing:
                party.join(user)
    return JsonResponse(room_data(party, request.user, private=True))


@never_cache
@require_POST
def set_scene(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите в аккаунт, чтобы открыть сессию.", 401)
    data = payload(request)
    with transaction.atomic():
        party = ship_parties().select_for_update(of=("self",)).filter(invite_code=code, gm=request.user).first()
        if party is None:
            return problem("Сессия недоступна для этого аккаунта.", 404)
        if set(data) == {"singerRevealed"}:
            if SHIP_SCENES[party.current_scene].visual != "lighthouse-interior":
                return problem("Откройте сцену «Маяк и Певчий».", 409)
            if type(data["singerRevealed"]) is not bool:
                return problem("Выберите, показывать ли Певчего.")
            party.lighthouse_singer_revealed = data["singerRevealed"]
            fields = ["lighthouse_singer_revealed"]
        else:
            index = data.get("index")
            if type(index) is not int or not 0 <= index < len(SHIP_SCENES):
                return problem("Выберите сцену из списка.")
            fields = ["current_scene"]
            if index != party.current_scene and party.lighthouse_singer_revealed:
                party.lighthouse_singer_revealed = False
                fields.append("lighthouse_singer_revealed")
            party.current_scene = index
        party.stage_version += 1
        party.save(update_fields=[*fields, "stage_version"])
    return JsonResponse(room_data(party, request.user, private=True))


@never_cache
@require_http_methods(["GET", "POST"])
def character_sheet(request, code):
    if not request.user.is_authenticated:
        return problem("Войдите в аккаунт, чтобы открыть лист персонажа.", 401)
    memberships = PartyPlayer.objects.filter(party__adventure__slug=SHIP_SLUG, party__invite_code=code)
    if request.method == "GET":
        player_id = request.GET.get("player")
        if player_id is None:
            membership = memberships.filter(user=request.user).first()
        elif re.fullmatch(r"[0-9]{1,18}", player_id):
            membership = memberships.filter(party__gm=request.user, user_id=int(player_id)).first()
        else:
            membership = None
        if membership is None:
            return problem("Лист персонажа недоступен для этого аккаунта.", 404)
        characters = membership.characters.filter(owner_id=membership.user_id).order_by("pk")
        return JsonResponse({"characters": [serialize_character(character) for character in characters]})

    data = payload(request)
    name, description = data.get("name"), data.get("description")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 120:
        return problem("Введите имя персонажа длиной до 120 символов.")
    if not isinstance(description, str) or not 1 <= len(description.strip()) <= 2000:
        return problem("Введите описание персонажа длиной до 2000 символов.")
    with transaction.atomic():
        membership = memberships.select_for_update().filter(user=request.user).first()
        if membership is None:
            return problem("Лист персонажа недоступен для этого аккаунта.", 404)
        if membership.characters.filter(owner=request.user).exists():
            return problem("У вас уже есть персонаж в этой сессии.", 409)
        character = Character.objects.create(
            owner=request.user, party_player=membership, name=name.strip(), player_description=description.strip(),
        )
    return JsonResponse({"characters": [serialize_character(character)]}, status=201)
