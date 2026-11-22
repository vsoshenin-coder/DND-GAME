from django.contrib.auth.models import AbstractUser
from django.db import models


GAME_MASTER_GROUP = "game_masters"


class CustomUser(AbstractUser):
    display_name = models.CharField(max_length=80, blank=True)

    def __str__(self):
        return self.display_name or self.get_username()
