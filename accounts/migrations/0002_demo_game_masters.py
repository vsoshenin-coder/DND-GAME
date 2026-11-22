from django.contrib.auth.hashers import make_password
from django.db import migrations


def add_demo_game_masters(apps, schema_editor):
    alias = schema_editor.connection.alias
    Group = apps.get_model("auth", "Group")
    User = apps.get_model("accounts", "CustomUser")
    group, _ = Group.objects.using(alias).get_or_create(name="game_masters")

    for username, display_name in (("arthur", "Артур"), ("robert", "Роберт")):
        user, created = User.objects.using(alias).get_or_create(
            username=username,
            defaults={"display_name": display_name, "password": make_password(None)},
        )
        if created:
            user.groups.add(group)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]
    operations = [migrations.RunPython(add_demo_game_masters, migrations.RunPython.noop)]
