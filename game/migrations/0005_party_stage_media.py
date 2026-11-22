from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("game", "0004_tavern_positions")]
    operations = [
        migrations.AddField("party", "music_track", models.CharField(blank=True, max_length=24)),
        migrations.AddField("party", "music_volume", models.PositiveSmallIntegerField(default=55)),
        migrations.AddField("party", "stage_effect", models.CharField(blank=True, max_length=24)),
        migrations.AddField("party", "stage_effect_at", models.DateTimeField(blank=True, null=True)),
        migrations.AddField("party", "stage_version", models.PositiveIntegerField(default=0)),
    ]
