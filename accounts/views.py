from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from .forms import RegisterForm
from .models import GAME_MASTER_GROUP, CustomUser


def account_response(request):
    user = request.user
    profile = None
    if user.is_authenticated:
        profile = {"id": user.pk, "displayName": str(user), "username": user.get_username()}

    return JsonResponse({"user": profile, "csrfToken": get_token(request)})


@never_cache
@require_GET
def account(request):
    return account_response(request)


@require_GET
def game_masters(request):
    users = CustomUser.objects.filter(is_active=True, groups__name=GAME_MASTER_GROUP).order_by("display_name", "username")
    return JsonResponse({"gameMasters": [{"id": user.pk, "displayName": str(user)} for user in users]})


@never_cache
@require_POST
def sign_in(request):
    form = AuthenticationForm(request, data=request.POST)
    if not form.is_valid():
        return JsonResponse({"error": "Неверное имя пользователя или пароль."}, status=400)
    login(request, form.get_user())
    return account_response(request)


@never_cache
@require_POST
def register(request):
    if request.user.is_authenticated:
        return JsonResponse({"error": "Сначала выйдите из текущего аккаунта."}, status=400)
    form = RegisterForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"error": next(iter(form.errors.values()))[0]}, status=400)
    try:
        with transaction.atomic():
            user = form.save()
    except IntegrityError:
        return JsonResponse({"error": "Этот логин уже занят."}, status=400)
    login(request, user)
    return account_response(request)


@never_cache
@require_POST
def sign_out(request):
    logout(request)
    return account_response(request)
