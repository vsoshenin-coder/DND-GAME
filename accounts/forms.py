from django.contrib.auth.forms import UserCreationForm
from django.core.exceptions import ValidationError

from .models import CustomUser


class RegisterForm(UserCreationForm):
    class Meta(UserCreationForm.Meta):
        model = CustomUser
        fields = ("username", "display_name")

    def clean_password2(self):
        password = self.cleaned_data.get("password2", "")
        if len(password) < 8:
            raise ValidationError("Пароль должен содержать минимум 8 символов.")
        return password
