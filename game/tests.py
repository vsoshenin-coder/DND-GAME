from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from .models import (
    Adventure,
    Character,
    CharacterAbility,
    CharacterClass,
    CharacterSkill,
    CharacterSpellSlot,
    ModelAsset,
    Party,
)
from .sheet import Ability, Proficiency, Skill


class ShipSessionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.gm = users.get(username="arthur")
        cls.player = users.create_user(username="deckhand")
        cls.other = users.create_user(username="navigator")
        cls.stranger = users.create_user(username="visitor")

    def test_only_the_gm_can_reveal_the_lighthouse_singer(self):
        party = Party.objects.create(adventure=Adventure.objects.get(slug="last-tide"), gm=self.gm, name="Маяк")
        party.join(self.player)
        paths = {"code": party.invite_code}
        scene = reverse("session_scene", kwargs=paths)
        detail = reverse("session_detail", kwargs=paths)

        self.client.force_login(self.gm)
        self.assertEqual(self.client.post(scene, {"singerRevealed": True}, content_type="application/json").status_code, 409)
        response = self.client.post(scene, {"index": 5}, content_type="application/json")
        self.assertEqual(response.json()["scene"]["visual"], "lighthouse-interior")
        self.assertFalse(response.json()["scene"]["singerRevealed"])
        self.assertEqual(self.client.post(scene, {"singerRevealed": "true"}, content_type="application/json").status_code, 400)

        self.client.force_login(self.player)
        self.assertEqual(self.client.post(scene, {"singerRevealed": True}, content_type="application/json").status_code, 404)
        self.assertFalse(self.client.get(detail).json()["scene"]["singerRevealed"])
        self.client.force_login(self.gm)
        response = self.client.post(scene, {"singerRevealed": True}, content_type="application/json")
        self.assertTrue(response.json()["scene"]["singerRevealed"])

        self.client.force_login(self.player)
        self.assertTrue(self.client.get(detail).json()["scene"]["singerRevealed"])
        self.client.force_login(self.gm)
        self.client.post(scene, {"index": 4}, content_type="application/json")
        response = self.client.post(scene, {"index": 5}, content_type="application/json")
        self.assertFalse(response.json()["scene"]["singerRevealed"])

    def test_lighthouse_positions_include_floor_and_reject_wall_and_stairwell(self):
        party = Party.objects.create(adventure=Adventure.objects.get(slug="last-tide"), gm=self.gm, name="Маяк", current_scene=5)
        party.join(self.player)
        party.join(self.other)
        paths = {"code": party.invite_code}
        move = reverse("session_tavern_position", kwargs=paths)
        detail = reverse("session_detail", kwargs=paths)
        self.client.force_login(self.player)
        self.assertIsNone(self.client.get(detail).json()["players"][0]["position"])

        payload = {"visual": "lighthouse-interior", "x": 0.6, "z": 1.65}
        self.assertEqual(self.client.post(move, payload, content_type="application/json").status_code, 400)
        for invalid in [{"floor": "roof"}, {"x": 3.04}, {"x": 0.4, "z": 0.5}]:
            response = self.client.post(move, {**payload, "floor": "upper", **invalid}, content_type="application/json")
            self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.post(move, {**payload, "floor": "lantern"}, content_type="application/json").status_code, 400)

        response = self.client.post(move, {**payload, "floor": "lower", "playerId": self.other.pk}, content_type="application/json")
        self.assertEqual(response.json()["position"], {"floor": "lower", "x": 0.6, "z": 1.65, "version": 1})
        self.client.force_login(self.gm)
        response = self.client.post(move, {**payload, "floor": "upper", "playerId": self.player.pk}, content_type="application/json")
        self.assertEqual(response.json()["position"], {"floor": "upper", "x": 0.6, "z": 1.65, "version": 2})
        self.client.force_login(self.other)
        positions = {entry["id"]: entry["position"] for entry in self.client.get(detail).json()["players"]}
        self.assertIsNone(positions[self.other.pk])
        self.assertEqual(positions[self.player.pk], response.json()["position"])
        self.client.force_login(self.player)
        self.assertEqual(self.client.post(move, {**payload, "floor": "lantern", "x": 0.15, "z": -0.54},
                                          content_type="application/json").status_code, 400)
        response = self.client.post(move, {**payload, "floor": "lantern", "x": -0.92, "z": 1.58}, content_type="application/json")
        self.assertEqual(response.json()["position"], {"floor": "lantern", "x": -0.92, "z": 1.58, "version": 3})

    def test_invited_players_can_read_only_the_published_scene(self):
        sessions = reverse("session_list")
        self.assertEqual(self.client.get(sessions).status_code, 401)
        self.client.force_login(self.player)
        fields = {"name": "Первый рейс", "durationHours": 3, "playerIdentifiers": self.player.username}
        self.assertEqual(self.client.post(sessions, fields, content_type="application/json").status_code, 403)
        self.client.force_login(self.gm)
        invalid = self.client.post(sessions, {**fields, "playerIdentifiers": "missing-player"}, content_type="application/json")
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(Party.objects.count(), 0)
        response = self.client.post(sessions, fields, content_type="application/json")
        self.assertEqual(response.status_code, 201)
        room = response.json()
        code = room["code"]
        self.assertEqual(room["role"], "gm")
        self.assertNotIn("scenes", room)

        detail = reverse("session_detail", kwargs={"code": code})
        scene = reverse("session_scene", kwargs={"code": code})
        players = reverse("session_players", kwargs={"code": code})
        control = reverse("session_control", kwargs={"code": code})
        media = reverse("session_media", kwargs={"code": code})
        self.assertIn("notes", self.client.get(control).json()["scenes"][0])
        self.assertNotIn("scenes", self.client.get(detail).json())
        self.assertEqual(self.client.post(media, {"track": "sea"}, content_type="application/json").status_code, 200)
        effect = self.client.post(media, {"effect": "mist"}, content_type="application/json").json()["effect"]
        for _ in range(2):
            added = self.client.post(players, {"playerIdentifiers": f"#{self.other.pk}"}, content_type="application/json")
            self.assertEqual(added.status_code, 200)
            self.assertEqual(len(added.json()["players"]), 2)

        self.assertEqual(self.client.post(scene, {"index": 3}, content_type="application/json").status_code, 200)
        self.client.force_login(self.player)
        room = self.client.get(detail).json()
        self.assertEqual(room["role"], "player")
        self.assertEqual(room["scene"]["title"], "Открытое море")
        self.assertNotIn("scenes", room)
        self.assertNotIn("notes", room["scene"])
        self.assertEqual(room["music"]["track"], "sea")
        self.assertEqual(room["effect"], effect)
        self.assertEqual(self.client.get(control).status_code, 404)
        self.assertEqual(self.client.post(media, {"track": "fog"}, content_type="application/json").status_code, 404)
        self.assertEqual(self.client.post(scene, {"index": 0}, content_type="application/json").status_code, 404)
        self.assertEqual(self.client.post(players, {"playerIdentifiers": self.stranger.username}, content_type="application/json").status_code, 404)
        self.assertEqual(len(self.client.get(sessions).json()["rooms"]), 1)

        character_url = reverse("session_character", kwargs={"code": code})
        draft = self.client.post(character_url, {"name": "Лоцман", "description": "Знает отмели"}, content_type="application/json")
        self.assertEqual(draft.status_code, 201)
        character_id = draft.json()["characters"][0]["id"]
        CharacterAbility.objects.create(character_id=character_id, code=Ability.DEXTERITY, score=14)
        sheet = self.client.get(character_url).json()["characters"][0]
        self.assertEqual(sheet["abilities"][1], {"name": "Ловкость", "score": 14, "modifier": 2, "save": 2})

        self.client.force_login(self.other)
        self.assertEqual(self.client.get(character_url).json(), {"characters": []})
        self.client.force_login(self.stranger)
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.assertEqual(self.client.get(character_url).status_code, 404)
        self.assertEqual(self.client.get(sessions).json()["rooms"], [])

    def test_tavern_move_persists_only_for_the_signed_in_player(self):
        party = Party.objects.create(adventure=Adventure.objects.get(slug="last-tide"), gm=self.gm, name="Таверна")
        membership = party.join(self.player)
        guest = party.join(self.other)
        url = reverse("session_tavern_position", kwargs={"code": party.invite_code})
        self.client.force_login(self.stranger)
        self.assertEqual(self.client.post(url, {"x": 0, "z": 0}, content_type="application/json").status_code, 404)
        self.client.force_login(self.player)
        self.assertEqual(self.client.post(url, {"x": 0.6, "z": -1.6}, content_type="application/json").status_code, 400)
        response = self.client.post(url, {"x": 0, "z": 0, "playerId": self.other.pk}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["position"], {"x": 0, "z": 0, "version": 1})
        guest.refresh_from_db()
        self.assertIsNone(guest.tavern_x)
        self.client.force_login(self.other)
        room_url = reverse("session_detail", kwargs={"code": party.invite_code})
        self.assertEqual(self.client.get(room_url).json()["players"][0]["position"], response.json()["position"])
        party.current_scene = 2
        party.save(update_fields=["current_scene"])
        self.assertEqual(self.client.post(url, {"x": 0, "z": 0}, content_type="application/json").status_code, 409)
        membership.refresh_from_db()
        self.assertEqual(membership.tavern_move, 1)
        party.current_scene = 0
        party.save(update_fields=["current_scene"])
        self.client.force_login(self.gm)
        self.assertEqual(self.client.post(url, {"x": 0.75, "z": 0.25, "playerId": self.other.pk}, content_type="application/json").status_code, 200)
        guest.refresh_from_db()
        self.assertEqual(guest.tavern_x, 0.75)

    def test_harbor_positions_persist_separately_and_reject_water(self):
        party = Party.objects.create(adventure=Adventure.objects.get(slug="last-tide"), gm=self.gm, name="Пирс", current_scene=2)
        member = party.join(self.player)
        other = party.join(self.other)
        url = reverse("session_tavern_position", kwargs={"code": party.invite_code})
        room = reverse("session_detail", kwargs={"code": party.invite_code})
        self.client.force_login(self.player)
        visual = {"visual": "miran-harbor"}
        for x, z in [(5, 0), (-7, -1), (9.85, 3.5)]:
            self.assertEqual(self.client.post(url, {**visual, "x": x, "z": z}, content_type="application/json").status_code, 400)
        response = self.client.post(
            url, {**visual, "x": 10.85, "z": 1.5, "playerId": other.user_id}, content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        position = {"x": 10.85, "z": 1.5, "version": 1}
        self.assertEqual(response.json()["position"], position)
        self.client.force_login(self.other)
        players = {player["id"]: player for player in self.client.get(room).json()["players"]}
        self.assertEqual(players[self.player.pk]["position"], position)
        self.assertIsNone(players[self.other.pk]["position"])
        party.current_scene = 0
        party.save(update_fields=["current_scene"])
        self.assertEqual(self.client.post(url, {**visual, "x": 0, "z": 0}, content_type="application/json").status_code, 409)
        member.refresh_from_db()
        self.assertIsNone(member.tavern_x)
        self.assertEqual(member.harbor_move, 1)


class GameModelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.first = users.create(username="first")
        cls.second = users.create(username="second")
        cls.adventure = Adventure.objects.create(title="The tower", published_at=timezone.now())

    def test_catalog_and_shared_assets(self):
        Adventure.objects.create(title="Draft")
        Adventure.objects.create(title="Scheduled", published_at=timezone.now() + timedelta(days=1))
        asset = ModelAsset.objects.create(
            source_file="models/originals/tower.glb",
            preview_file="models/previews/tower.glb",
            processing_status=ModelAsset.Status.READY,
        )
        self.adventure.overview_model = asset
        self.adventure.save(update_fields=["overview_model"])
        self.assertEqual(list(Adventure.objects.published()), [self.adventure])
        self.assertEqual(Adventure.objects.published().get().overview_model.preview_file.name, asset.preview_file.name)
        with self.assertRaises(IntegrityError), transaction.atomic():
            ModelAsset.objects.create(
                source_file="models/originals/other.glb",
                processing_status=ModelAsset.Status.READY,
            )

    def test_roles_and_character_assignment(self):
        first_party = Party.objects.create(adventure=self.adventure, gm=self.first, name="First")
        second_party = Party.objects.create(adventure=self.adventure, gm=self.second, name="Second")
        self.assertNotEqual(first_party.invite_code, second_party.invite_code)
        with self.assertRaises(ValidationError):
            first_party.join(self.first)
        membership = first_party.join(self.second)
        self.assertEqual(first_party.join(self.second), membership)
        other_membership = second_party.join(self.first)
        character = Character.objects.create(owner=self.first, player_description="A cartographer")
        with self.assertRaises(ValidationError):
            character.assign_to_party(membership)
        character.assign_to_party(other_membership)
        character.refresh_from_db()
        self.assertEqual(character.party_player.party, second_party)
        second_party.delete()
        character.refresh_from_db()
        self.assertIsNone(character.party_player)

    def test_character_sheet_bonuses_and_constraints(self):
        character = Character.objects.create(
            owner=self.first, player_description="An explorer",
            proficiency_bonus=3, max_hp=22, current_hp=18,
        )
        CharacterClass.objects.create(character=character, class_name="Rogue", level=4)
        CharacterClass.objects.create(character=character, class_name="Wizard", level=1)
        self.assertEqual(character.total_level, 5)
        dexterity = CharacterAbility.objects.create(
            character=character, code=Ability.DEXTERITY, score=18, save_proficient=True,
        )
        CharacterAbility.objects.create(character=character, code=Ability.WISDOM, score=9)
        CharacterSkill.objects.create(character=character, skill=Skill.STEALTH, proficiency=Proficiency.EXPERTISE)
        CharacterSkill.objects.create(character=character, skill=Skill.PERCEPTION, proficiency=Proficiency.HALF)
        CharacterSkill.objects.create(character=character, skill=Skill.SLEIGHT_OF_HAND, bonus_override=8)
        bonuses = character.skill_bonuses()
        self.assertEqual(len(bonuses), 18)
        self.assertEqual(bonuses[Skill.STEALTH], 10)
        self.assertEqual(bonuses[Skill.PERCEPTION], 0)
        self.assertEqual(bonuses[Skill.SLEIGHT_OF_HAND], 8)
        self.assertEqual(bonuses[Skill.ACROBATICS], 4)
        self.assertIsNone(bonuses[Skill.ARCANA])
        self.assertEqual(dexterity.saving_throw_bonus, 7)

        with self.assertRaises(IntegrityError), transaction.atomic():
            Character.objects.filter(pk=character.pk).update(current_hp=23)
        with self.assertRaises(IntegrityError), transaction.atomic():
            CharacterSpellSlot.objects.create(character=character, spell_level=1, total_slots=2, expended_slots=3)
