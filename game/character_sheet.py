from .sheet import Ability, Skill


def serialize_character(character):
    abilities = {ability.code: ability for ability in character.abilities.all()}
    return {
        "id": character.pk,
        "name": str(character),
        "description": character.player_description,
        "race": character.race,
        "background": character.background,
        "classes": [
            {"name": entry.class_name, "subclass": entry.subclass_name, "level": entry.level}
            for entry in character.classes.all().order_by("pk")
        ],
        "combat": {
            "hp": character.current_hp,
            "maxHp": character.max_hp,
            "ac": character.armor_class,
            "initiative": character.initiative_bonus,
            "speed": character.walking_speed_ft,
            "proficiency": character.proficiency_bonus,
        },
        "abilities": [
            {
                "name": ability.label,
                "score": row.score if (row := abilities.get(ability.value)) else None,
                "modifier": row.modifier if row else None,
                "save": row.saving_throw_bonus if row else None,
            }
            for ability in Ability
        ],
        "skills": [{"name": Skill(skill).label, "bonus": bonus} for skill, bonus in character.skill_bonuses().items()],
        "features": list(character.features.order_by("pk").values("id", "name", "details")),
        "attacks": list(character.attacks.order_by("pk").values("id", "name", "attack_bonus", "damage_and_type", "details")),
        "items": list(character.items.order_by("pk").values("id", "name", "quantity", "details")),
        "spells": [
            {"id": spell.pk, "name": spell.name, "level": spell.spell_level, "details": spell.details}
            for source in character.spellcasting_sources.prefetch_related("spells").order_by("pk")
            for spell in source.spells.all()
        ],
    }
