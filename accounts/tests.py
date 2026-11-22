from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import Client, TestCase
from django.urls import reverse

from .models import GAME_MASTER_GROUP


class AccountViewsTests(TestCase):
    def test_registration_creates_player_account_and_signs_in(self):
        client = Client(enforce_csrf_checks=True)
        token = client.get(reverse("account")).json()["csrfToken"]
        fields = {
            "username": "sailor",
            "display_name": "Моряк",
            "password1": "a-local-test-password",
            "password2": "a-local-test-password",
        }
        response = client.post(reverse("account_register"), fields, headers={"X-CSRFToken": token})
        self.assertEqual(response.status_code, 200)
        user = get_user_model().objects.get(username="sailor")
        self.assertEqual(response.json()["user"], {"id": user.pk, "username": "sailor", "displayName": "Моряк"})
        self.assertFalse(user.groups.filter(name=GAME_MASTER_GROUP).exists())

    def test_game_masters_lists_only_active_members_of_the_group(self):
        User = get_user_model()
        group = Group.objects.get(name=GAME_MASTER_GROUP)
        inactive = User.objects.create_user(username="inactive-gm", display_name="Неактивный", is_active=False)
        inactive.groups.add(group)
        User.objects.create_user(username="player", display_name="Игрок")

        response = self.client.get(reverse("account_game_masters"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            "gameMasters": [
                {"id": User.objects.get(username="arthur").pk, "displayName": "Артур"},
                {"id": User.objects.get(username="robert").pk, "displayName": "Роберт"},
            ],
        })

    def test_session_login_profile_and_logout(self):
        user = get_user_model().objects.create_user(
            username="traveller", password="a-local-test-password", display_name="Путник",
        )
        client = Client(enforce_csrf_checks=True)
        account_url = reverse("account")
        login_url = reverse("account_login")
        logout_url = reverse("account_logout")
        credentials = {"username": "traveller", "password": "a-local-test-password"}

        anonymous = client.get(account_url).json()
        self.assertIsNone(anonymous["user"])
        self.assertEqual(client.post(login_url, credentials).status_code, 403)

        invalid = client.post(
            login_url, {**credentials, "password": "wrong"},
            headers={"X-CSRFToken": anonymous["csrfToken"]},
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertIsNone(client.get(account_url).json()["user"])

        login_response = client.post(login_url, credentials, headers={"X-CSRFToken": anonymous["csrfToken"]})
        self.assertEqual(login_response.status_code, 200)
        signed_in = login_response.json()
        self.assertEqual(signed_in["user"], {"id": user.pk, "username": "traveller", "displayName": "Путник"})
        self.assertIn("no-store", login_response.headers["Cache-Control"])
        self.assertEqual(client.get(account_url).json()["user"], signed_in["user"])

        self.assertEqual(client.get(logout_url).status_code, 405)
        logout_response = client.post(logout_url, headers={"X-CSRFToken": signed_in["csrfToken"]})
        self.assertEqual(logout_response.status_code, 200)
        self.assertIsNone(logout_response.json()["user"])
        self.assertIsNone(client.get(account_url).json()["user"])
