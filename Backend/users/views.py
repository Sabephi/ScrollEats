from django.db.models import Q
from rest_framework import status
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAuthenticatedOrReadOnly, IsAdminUser
from rest_framework.generics import RetrieveUpdateDestroyAPIView, RetrieveAPIView, ListAPIView
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404

from .serializers import UserProfileSerializer
from recipes.models import Recipe, Comment
from recipes.serializers import RecipeSerializer

User = get_user_model()


@api_view(['POST'])
@permission_classes([AllowAny])
def register_user(request):
    username = request.data.get('username')
    email = request.data.get('email')
    password = request.data.get('password')

    if not username or not password or not email:
        return Response(
            {'detail': 'Wszystkie pola są wymagane.'},
            status=status.HTTP_400_BAD_REQUEST
        )

    if User.objects.filter(username=username).exists():
        return Response(
            {'detail': 'Użytkownik o takiej nazwie już istnieje.'},
            status=status.HTTP_400_BAD_REQUEST
        )

    if User.objects.filter(email=email).exists():
        return Response(
            {'detail': 'Konto na ten adres e-mail już istnieje.'},
            status=status.HTTP_400_BAD_REQUEST
        )

    user = User.objects.create_user(
        username=username,
        email=email,
        password=password
    )
    user.save()

    return Response(
        {'detail': 'Konto zostało pomyślnie utworzone.'},
        status=status.HTTP_201_CREATED
    )


class UserProfileView(RetrieveUpdateDestroyAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.is_superuser:
            return Response(
                {'detail': 'Nie można usunąć głównego konta administratora.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicUserProfileView(RetrieveAPIView):
    queryset = User.objects.all()
    serializer_class = UserProfileSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    lookup_field = 'username'


class PublicUserFavoritesView(ListAPIView):
    permission_classes = [IsAuthenticatedOrReadOnly]
    serializer_class = RecipeSerializer

    def get_queryset(self):
        username = self.kwargs.get('username')
        target_user = get_object_or_404(User, username=username)

        if self.request.user != target_user and not target_user.is_favorites_public:
            return Recipe.objects.none()

        try:
            recipe_ids = target_user.favorite_recipes.values_list('recipe_id', flat=True)
            qs = Recipe.objects.filter(id__in=recipe_ids)
        except Exception:
            qs = target_user.favorite_recipes.all()

        user = self.request.user
        if user.is_authenticated and (user.is_staff or user.is_superuser):
            return qs
        if user.is_authenticated:
            return qs.filter(Q(is_hidden=False) | Q(author=user))
        return qs.filter(is_hidden=False)


@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_users_list(request):
    recipe_fields = [f.name for f in Recipe._meta.get_fields()]
    recipe_author_field = 'author' if 'author' in recipe_fields else ('user' if 'user' in recipe_fields else None)

    users = User.objects.all().order_by('-date_joined')
    data = []

    for u in users:
        if u.is_superuser:
            role = 'Admin'
        elif u.is_staff:
            role = 'Moderator'
        else:
            role = 'User'

        recipes_count = Recipe.objects.filter(**{recipe_author_field: u}).count() if recipe_author_field else 0
        comments_count = Comment.objects.filter(author=u).count()

        data.append({
            'id': u.id,
            'username': u.username,
            'email': u.email or '—',
            'role': role,
            'recipes_count': recipes_count,
            'comments_count': comments_count,
            'date_joined': u.date_joined.strftime('%Y-%m-%d') if u.date_joined else '—',
        })

    return Response(data)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
def admin_user_detail(request, pk):
    user = get_object_or_404(User, pk=pk)

    if request.method == 'DELETE':
        if user == request.user:
            return Response(
                {'error': 'Nie możesz usunąć własnego konta administratora.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if 'role' in request.data:
        role = request.data['role']
        if role == 'Admin':
            user.is_staff = True
            user.is_superuser = True
        elif role == 'Moderator':
            user.is_staff = True
            user.is_superuser = False
        else:
            user.is_staff = False
            user.is_superuser = False

        if hasattr(user, 'role'):
            user.role = role

    user.save()
    return Response({
        'id': user.id,
        'role': 'Admin' if user.is_superuser else ('Moderator' if user.is_staff else 'User'),
    })