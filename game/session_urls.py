from django.urls import path

from . import sessions


urlpatterns = [
    path("", sessions.room_list, name="session_list"),
    path("<uuid:code>/", sessions.room_detail, name="session_detail"),
    path("<uuid:code>/control/", sessions.control_detail, name="session_control"),
    path("<uuid:code>/media/", sessions.set_stage_media, name="session_media"),
    path("<uuid:code>/players/", sessions.add_players, name="session_players"),
    path("<uuid:code>/scene/", sessions.set_scene, name="session_scene"),
    path("<uuid:code>/character/", sessions.character_sheet, name="session_character"),
    path("<uuid:code>/tavern-position/", sessions.move_tavern_actor, name="session_tavern_position"),
]
