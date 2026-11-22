from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [("game", "0001_initial")]
    operations = [
        migrations.AddField("adventure", "slug", models.SlugField(blank=True, null=True, unique=True)),
        migrations.AddField(
            "party", "duration_hours",
            models.PositiveSmallIntegerField(choices=[(3, "3 часа"), (5, "5 часов")], default=3),
        ),
        migrations.AddField("party", "current_scene", models.PositiveSmallIntegerField(default=0)),
    ]
