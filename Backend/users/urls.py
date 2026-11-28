from django.urls import path
from .views import (
    register_user,
    UserProfileView,
    PublicUserProfileView,
    PublicUserFavoritesView,
    admin_users_list,
    admin_user_detail,
)

urlpatterns = [
    path('register/', register_user, name='register'),
    path('profile/', UserProfileView.as_view(), name='profile'),
    path('profile/<str:username>/', PublicUserProfileView.as_view(), name='public-profile'),
    path('profile/<str:username>/favorites/', PublicUserFavoritesView.as_view(), name='public-profile-favorites'),
    path('admin/users/', admin_users_list, name='admin-users-list'),
    path('admin/users/<int:pk>/', admin_user_detail, name='admin-user-detail'),
]