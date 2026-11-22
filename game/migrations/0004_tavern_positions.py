from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("game", "0003_ship_adventure")]
    operations = [
        migrations.AddField("partyplayer", "tavern_x", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "tavern_z", models.FloatField(blank=True, null=True)),
        migrations.AddField("partyplayer", "tavern_move", models.PositiveIntegerField(default=0)),
    ]
