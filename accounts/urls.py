from django.urls import path

from . import views


urlpatterns = [
    path("", views.account, name="account"),
    path("game-masters/", views.game_masters, name="account_game_masters"),
    path("login/", views.sign_in, name="account_login"),
    path("register/", views.register, name="account_register"),
    path("logout/", views.sign_out, name="account_logout"),
]
