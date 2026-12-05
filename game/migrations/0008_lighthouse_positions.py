from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("game", "0007_lighthouse_singer")]

    operations = [
        migrations.AddField("partyplayer", "lighthouse_floor", models.CharField(default="lower", max_length=8)),
        migrations.AddField("partyplayer", "lighthouse_x", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "lighthouse_z", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "lighthouse_move", models.PositiveIntegerField(default=0)),
    ]
