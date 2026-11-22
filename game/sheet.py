from django.db import models


class Ability(models.TextChoices):
    STRENGTH = "str", "Сила"
    DEXTERITY = "dex", "Ловкость"
    CONSTITUTION = "con", "Телосложение"
    INTELLIGENCE = "int", "Интеллект"
    WISDOM = "wis", "Мудрость"
    CHARISMA = "cha", "Харизма"


class Skill(models.TextChoices):
    ACROBATICS = "acrobatics", "Акробатика"
    ANIMAL_HANDLING = "animal_handling", "Уход за животными"
    ARCANA = "arcana", "Магия"
    ATHLETICS = "athletics", "Атлетика"
    DECEPTION = "deception", "Обман"
    HISTORY = "history", "История"
    INSIGHT = "insight", "Проницательность"
    INTIMIDATION = "intimidation", "Запугивание"
    INVESTIGATION = "investigation", "Анализ"
    MEDICINE = "medicine", "Медицина"
    NATURE = "nature", "Природа"
    PERCEPTION = "perception", "Восприятие"
    PERFORMANCE = "performance", "Выступление"
    PERSUASION = "persuasion", "Убеждение"
    RELIGION = "religion", "Религия"
    SLEIGHT_OF_HAND = "sleight_of_hand", "Ловкость рук"
    STEALTH = "stealth", "Скрытность"
    SURVIVAL = "survival", "Выживание"


SKILL_ABILITIES = {
    Skill.ACROBATICS: Ability.DEXTERITY,
    Skill.ANIMAL_HANDLING: Ability.WISDOM,
    Skill.ARCANA: Ability.INTELLIGENCE,
    Skill.ATHLETICS: Ability.STRENGTH,
    Skill.DECEPTION: Ability.CHARISMA,
    Skill.HISTORY: Ability.INTELLIGENCE,
    Skill.INSIGHT: Ability.WISDOM,
    Skill.INTIMIDATION: Ability.CHARISMA,
    Skill.INVESTIGATION: Ability.INTELLIGENCE,
    Skill.MEDICINE: Ability.WISDOM,
    Skill.NATURE: Ability.INTELLIGENCE,
    Skill.PERCEPTION: Ability.WISDOM,
    Skill.PERFORMANCE: Ability.CHARISMA,
    Skill.PERSUASION: Ability.CHARISMA,
    Skill.RELIGION: Ability.INTELLIGENCE,
    Skill.SLEIGHT_OF_HAND: Ability.DEXTERITY,
    Skill.STEALTH: Ability.DEXTERITY,
    Skill.SURVIVAL: Ability.WISDOM,
}


class Proficiency(models.TextChoices):
    NONE = "none", "Без владения"
    HALF = "half", "Половинное владение"
    PROFICIENT = "proficient", "Владение"
    EXPERTISE = "expertise", "Компетентность"


def check_bonus(modifier, proficiency_bonus, proficiency, override):
    if override is not None:
        return override
    if modifier is None:
        return None
    if proficiency == Proficiency.NONE:
        return modifier
    if proficiency_bonus is None:
        return None
    numerator, denominator = {
        Proficiency.HALF: (1, 2),
        Proficiency.PROFICIENT: (1, 1),
        Proficiency.EXPERTISE: (2, 1),
    }[proficiency]
    return modifier + proficiency_bonus * numerator // denominator
