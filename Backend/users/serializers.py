from rest_framework import serializers
from django.contrib.auth import get_user_model

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'role', 'is_staff', 'is_superuser']

    def get_role(self, obj):
        if obj.is_superuser:
            return 'Admin'
        if obj.is_staff:
            return 'Moderator'
        return getattr(obj, 'role', None) or 'User'


class UserProfileSerializer(serializers.ModelSerializer):
    recipes_count = serializers.SerializerMethodField()
    saved_count = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'role', 'is_staff', 'is_superuser',
            'first_name', 'last_name',
            'bio', 'country', 'city', 'avatar',
            'recipes_count', 'saved_count',
            'is_favorites_public', 'is_collections_public',
            'is_history_public', 'is_my_recipes_public'
        ]
        read_only_fields = ['email', 'recipes_count', 'saved_count', 'role', 'is_staff', 'is_superuser']

    def get_role(self, obj):
        if obj.is_superuser:
            return 'Admin'
        if obj.is_staff:
            return 'Moderator'
        return getattr(obj, 'role', None) or 'User'

    def get_recipes_count(self, obj):
        return obj.recipes.count()

    def get_saved_count(self, obj):
        return obj.favorite_recipes.count()