from urllib.parse import urlsplit

from django.conf import settings
from django.http import FileResponse, Http404
from django.urls import include, path
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe


def frontend_page(filename):
    try:
        page = (settings.FRONTEND_DIST / filename).open("rb")
    except FileNotFoundError as error:
        raise Http404("Сначала соберите фронтенд командой npm run build в каталоге frontend.") from error
    return FileResponse(page, content_type="text/html; charset=utf-8")


def homepage(request, **_route_params):
    return frontend_page("index.html")


@require_safe
def sketch_room(request):
    return frontend_page("sketch-room.html")


@never_cache
@require_safe
def local_preview(request, model):
    host = urlsplit(f"//{request.get_host()}").hostname
    if not settings.DEBUG or host not in {"localhost", "127.0.0.1", "::1"}:
        raise Http404
    if model not in {"stronghold", "baker-and-the-bridge"}:
        raise Http404
    try:
        model_file = (settings.LOCAL_MODEL_DIR / f"{model}.glb").open("rb")
    except FileNotFoundError as error:
        raise Http404 from error
    return FileResponse(model_file, content_type="model/gltf-binary")


urlpatterns = [
    path("", homepage, name="homepage"),
    path("sketch-room/", sketch_room, name="sketch_room"),
    path("catalog/", homepage, name="catalog"),
    path("catalog/<slug:adventure_id>/", homepage, name="catalog_adventure"),
    path("catalog/<slug:adventure_id>/party/", homepage, name="party_setup"),
    path("sessions/", homepage, name="sessions"),
    path("sessions/<uuid:code>/", homepage, name="session_room"),
    path("sessions/<uuid:code>/control/", homepage, name="session_control_page"),
    path("api/sessions/", include("game.session_urls")),
    path("api/account/", include("accounts.urls")),
    path("api/local-preview/<slug:model>.glb", local_preview, name="local_preview"),
]
