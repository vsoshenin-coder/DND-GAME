from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("game", "0005_party_stage_media")]
    operations = [
        migrations.AddField("partyplayer", "harbor_x", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "harbor_z", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "harbor_move", models.PositiveIntegerField(default=0)),
    ]
