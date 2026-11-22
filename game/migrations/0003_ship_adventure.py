from django.db import migrations


def add_ship_adventure(apps, schema_editor):
    apps.get_model("game", "Adventure").objects.using(schema_editor.connection.alias).get_or_create(
        slug="last-tide",
        defaults={"title": "Корабль-призрак"},
    )


class Migration(migrations.Migration):
    dependencies = [("game", "0002_ship_sessions")]
    operations = [migrations.RunPython(add_ship_adventure, migrations.RunPython.noop)]
