import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models, transaction
from django.db.models import F, Q, Sum
from django.utils import timezone

from .sheet import Ability, Proficiency, SKILL_ABILITIES, Skill, check_bonus


class ModelAsset(models.Model):
    class Status(models.TextChoices):
        NOT_STARTED = "not_started", "Ожидает обработки"
        PROCESSING = "processing", "Обрабатывается"
        READY = "ready", "Готова"
        FAILED = "failed", "Ошибка"

    source_file = models.FileField(
        upload_to="models/originals/",
        validators=[FileExtensionValidator(["glb", "gltf"])],
    )
    preview_file = models.FileField(
        upload_to="models/previews/",
        blank=True,
        validators=[FileExtensionValidator(["glb"])],
    )
    processing_status = models.CharField(max_length=16, choices=Status, default=Status.NOT_STARTED)
    processing_error = models.TextField(blank=True)
    processing_report = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=~Q(processing_status="ready") | ~Q(preview_file=""),
                name="ready_asset_has_preview",
            ),
        ]


class AdventureQuerySet(models.QuerySet):
    def published(self):
        return self.filter(published_at__lte=timezone.now())


class Adventure(models.Model):
    title = models.CharField(max_length=255)
    slug = models.SlugField(null=True, blank=True, unique=True)
    synopsis = models.TextField(blank=True)
    overview_model = models.ForeignKey(
        ModelAsset, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="adventure_overviews",
    )
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)

    objects = AdventureQuerySet.as_manager()

    def __str__(self):
        return self.title


class Party(models.Model):
    adventure = models.ForeignKey(Adventure, on_delete=models.PROTECT, related_name="parties")
    gm = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="led_parties")
    name = models.CharField(max_length=120)
    invite_code = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    duration_hours = models.PositiveSmallIntegerField(choices=[(3, "3 часа"), (5, "5 часов")], default=3)
    current_scene = models.PositiveSmallIntegerField(default=0)
    music_track = models.CharField(max_length=24, blank=True)
    music_volume = models.PositiveSmallIntegerField(default=55)
    stage_effect = models.CharField(max_length=24, blank=True)
    stage_effect_at = models.DateTimeField(blank=True, null=True)
    stage_version = models.PositiveIntegerField(default=0)
    lighthouse_singer_revealed = models.BooleanField(default=False)

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if self.pk and self.players.filter(user_id=self.gm_id).exists():
            raise ValidationError({"gm": "Ведущий уже записан в эту партию как игрок."})

    @transaction.atomic
    def join(self, user):
        party = Party.objects.select_for_update().get(pk=self.pk)
        if user.pk == party.gm_id:
            raise ValidationError("Ведущий уже участвует в этой партии.")
        membership, _ = PartyPlayer.objects.get_or_create(party=party, user=user)
        return membership


class PartyPlayer(models.Model):
    party = models.ForeignKey(Party, on_delete=models.CASCADE, related_name="players")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="party_memberships")
    joined_at = models.DateTimeField(auto_now_add=True)
    tavern_x = models.FloatField(blank=True, null=True)
    tavern_z = models.FloatField(blank=True, null=True)
    tavern_move = models.PositiveIntegerField(default=0)
    harbor_x = models.FloatField(blank=True, null=True)
    harbor_z = models.FloatField(blank=True, null=True)
    harbor_move = models.PositiveIntegerField(default=0)
    lighthouse_floor = models.CharField(max_length=8, default="lower")
    lighthouse_x = models.FloatField(blank=True, null=True)
    lighthouse_z = models.FloatField(blank=True, null=True)
    lighthouse_move = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["party", "user"], name="unique_party_player"),
        ]

    def clean(self):
        super().clean()
        if Party.objects.filter(pk=self.party_id, gm_id=self.user_id).exists():
            raise ValidationError({"user": "Ведущий уже участвует в этой партии."})


class Character(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="characters")
    party_player = models.ForeignKey(
        PartyPlayer, null=True, blank=True, on_delete=models.SET_NULL, related_name="characters",
    )
    player_description = models.TextField()
    name = models.CharField(max_length=120, blank=True)
    race = models.CharField(max_length=120, blank=True)
    background = models.CharField(max_length=120, blank=True)
    alignment = models.CharField(max_length=80, blank=True)
    experience_points = models.PositiveIntegerField(null=True, blank=True)
    inspiration = models.BooleanField(default=False)
    proficiency_bonus = models.PositiveSmallIntegerField(null=True, blank=True)
    passive_perception = models.SmallIntegerField(null=True, blank=True)
    armor_class = models.PositiveSmallIntegerField(null=True, blank=True)
    initiative_bonus = models.SmallIntegerField(null=True, blank=True)
    walking_speed_ft = models.PositiveSmallIntegerField(null=True, blank=True)
    max_hp = models.PositiveIntegerField(null=True, blank=True)
    current_hp = models.PositiveIntegerField(null=True, blank=True)
    temporary_hp = models.PositiveIntegerField(default=0)
    death_save_successes = models.PositiveSmallIntegerField(default=0)
    death_save_failures = models.PositiveSmallIntegerField(default=0)
    age_description = models.CharField(max_length=80, blank=True)
    height_cm = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    weight_kg = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    eye_color = models.CharField(max_length=80, blank=True)
    skin = models.CharField(max_length=120, blank=True)
    hair = models.CharField(max_length=120, blank=True)
    portrait = models.FileField(upload_to="characters/portraits/", blank=True)
    avatar_model = models.ForeignKey(
        ModelAsset, null=True, blank=True, on_delete=models.SET_NULL, related_name="character_avatars",
    )
    personality_traits = models.TextField(blank=True)
    ideals = models.TextField(blank=True)
    bonds = models.TextField(blank=True)
    flaws = models.TextField(blank=True)
    backstory = models.TextField(blank=True)
    goals = models.TextField(blank=True)
    allies_and_organizations = models.TextField(blank=True)
    copper = models.PositiveIntegerField(default=0)
    silver = models.PositiveIntegerField(default=0)
    electrum = models.PositiveIntegerField(default=0)
    gold = models.PositiveIntegerField(default=0)
    platinum = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(current_hp__isnull=True)
                | (Q(max_hp__isnull=False) & Q(current_hp__lte=F("max_hp"))),
                name="character_current_hp_within_max",
            ),
            models.CheckConstraint(
                condition=Q(death_save_successes__lte=3, death_save_failures__lte=3),
                name="character_death_save_limits",
            ),
            models.CheckConstraint(
                condition=(Q(height_cm__isnull=True) | Q(height_cm__gt=0))
                & (Q(weight_kg__isnull=True) | Q(weight_kg__gt=0)),
                name="character_positive_measurements",
            ),
        ]

    def __str__(self):
        return self.name or f"Черновик #{self.pk}"

    def clean(self):
        super().clean()
        if PartyPlayer.objects.filter(pk=self.party_player_id).exclude(user_id=self.owner_id).exists():
            raise ValidationError({"party_player": "К партии можно прикрепить только своего персонажа."})

    def assign_to_party(self, membership):
        if membership.user_id != self.owner_id:
            raise ValidationError({"party_player": "К партии можно прикрепить только своего персонажа."})
        self.party_player = membership
        self.save(update_fields=["party_player"])

    @property
    def total_level(self):
        return self.classes.aggregate(total=Sum("level"))["total"]

    def skill_bonuses(self):
        scores = {ability.code: ability.modifier for ability in self.abilities.all()}
        training = {entry.skill: entry for entry in self.skill_proficiencies.all()}
        return {
            skill: check_bonus(
                scores.get(ability), self.proficiency_bonus,
                training[skill].proficiency if skill in training else Proficiency.NONE,
                training[skill].bonus_override if skill in training else None,
            )
            for skill, ability in SKILL_ABILITIES.items()
        }


class CharacterClass(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="classes")
    class_name = models.CharField(max_length=120)
    subclass_name = models.CharField(max_length=120, blank=True)
    level = models.PositiveSmallIntegerField()
    hit_die_sides = models.PositiveSmallIntegerField(null=True, blank=True)
    hit_dice_remaining = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "class_name"], name="unique_character_class"),
            models.CheckConstraint(condition=Q(level__range=(1, 20)), name="character_class_level_range"),
            models.CheckConstraint(
                condition=Q(hit_die_sides__in=(4, 6, 8, 10, 12, 20)), name="character_hit_die_sides",
            ),
            models.CheckConstraint(
                condition=Q(hit_dice_remaining__lte=F("level")), name="character_hit_dice_within_level",
            ),
        ]


class CharacterAbility(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="abilities")
    code = models.CharField(max_length=3, choices=Ability)
    score = models.PositiveSmallIntegerField()
    save_proficient = models.BooleanField(default=False)
    save_bonus_override = models.SmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "code"], name="unique_character_ability"),
            models.CheckConstraint(condition=Q(code__in=Ability.values), name="character_ability_code"),
            models.CheckConstraint(condition=Q(score__range=(1, 30)), name="character_ability_score_range"),
        ]

    @property
    def modifier(self):
        return (self.score - 10) // 2

    @property
    def saving_throw_bonus(self):
        proficiency = Proficiency.PROFICIENT if self.save_proficient else Proficiency.NONE
        return check_bonus(self.modifier, self.character.proficiency_bonus, proficiency, self.save_bonus_override)


class CharacterSkill(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="skill_proficiencies")
    skill = models.CharField(max_length=20, choices=Skill)
    proficiency = models.CharField(max_length=10, choices=Proficiency, default=Proficiency.NONE)
    bonus_override = models.SmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "skill"], name="unique_character_skill"),
            models.CheckConstraint(condition=Q(skill__in=Skill.values), name="character_skill_code"),
            models.CheckConstraint(
                condition=Q(proficiency__in=Proficiency.values), name="character_skill_proficiency",
            ),
        ]


class CharacterProficiency(models.Model):
    class Kind(models.TextChoices):
        LANGUAGE = "language", "Язык"
        ARMOR = "armor", "Доспехи"
        WEAPON = "weapon", "Оружие"
        TOOL = "tool", "Инструмент"
        OTHER = "other", "Прочее"

    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="other_proficiencies")
    kind = models.CharField(max_length=8, choices=Kind)
    name = models.CharField(max_length=120)
    details = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "kind", "name"], name="unique_character_proficiency"),
        ]


class CharacterAttack(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="attacks")
    name = models.CharField(max_length=120)
    attack_bonus = models.SmallIntegerField(null=True, blank=True)
    damage_and_type = models.CharField(max_length=120, blank=True)
    details = models.TextField(blank=True)


class CharacterItem(models.Model):
    class Kind(models.TextChoices):
        EQUIPMENT = "equipment", "Снаряжение"
        TREASURE = "treasure", "Сокровище"

    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="items")
    kind = models.CharField(max_length=9, choices=Kind, default=Kind.EQUIPMENT)
    name = models.CharField(max_length=120)
    quantity = models.PositiveIntegerField(default=1)
    details = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name="character_item_positive_quantity"),
        ]


class CharacterFeature(models.Model):
    class Kind(models.TextChoices):
        FEATURE = "feature", "Умение или способность"
        ADDITIONAL = "additional", "Дополнительное умение"
        FEAT = "feat", "Черта"

    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="features")
    kind = models.CharField(max_length=10, choices=Kind)
    name = models.CharField(max_length=120)
    details = models.TextField(blank=True)


class CharacterNote(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="notes")
    title = models.CharField(max_length=120, blank=True)
    body = models.TextField()


class CharacterSpellcasting(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="spellcasting_sources")
    character_class = models.ForeignKey(
        CharacterClass, null=True, blank=True, on_delete=models.CASCADE, related_name="spellcasting_sources",
    )
    source_name = models.CharField(max_length=120)
    ability = models.CharField(max_length=3, choices=Ability, blank=True)
    save_dc = models.PositiveSmallIntegerField(null=True, blank=True)
    attack_bonus = models.SmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(save_dc__gt=0), name="character_spell_save_dc_positive"),
        ]

    def clean(self):
        super().clean()
        if CharacterClass.objects.filter(pk=self.character_class_id).exclude(character_id=self.character_id).exists():
            raise ValidationError({"character_class": "Класс принадлежит другому персонажу."})


class CharacterSpellSlot(models.Model):
    character = models.ForeignKey(Character, on_delete=models.CASCADE, related_name="spell_slots")
    pool = models.CharField(max_length=40, default="standard")
    spell_level = models.PositiveSmallIntegerField()
    total_slots = models.PositiveSmallIntegerField()
    expended_slots = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["character", "pool", "spell_level"], name="unique_character_spell_slot"),
            models.CheckConstraint(condition=Q(spell_level__range=(1, 9)), name="character_spell_slot_level"),
            models.CheckConstraint(
                condition=Q(expended_slots__lte=F("total_slots")), name="character_spell_slot_limits",
            ),
        ]


class CharacterSpell(models.Model):
    spellcasting = models.ForeignKey(CharacterSpellcasting, on_delete=models.CASCADE, related_name="spells")
    name = models.CharField(max_length=120)
    spell_level = models.PositiveSmallIntegerField()
    prepared = models.BooleanField(default=False)
    details = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["spellcasting", "name"], name="unique_spell_per_source"),
            models.CheckConstraint(condition=Q(spell_level__lte=9), name="character_spell_level"),
        ]
