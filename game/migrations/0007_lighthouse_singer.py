from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("game", "0006_harbor_positions")]

    operations = [
        migrations.AddField(
            model_name="party",
            name="lighthouse_singer_revealed",
            field=models.BooleanField(default=False),
        ),
    ]
