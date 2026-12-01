from django.db.models import Q, Count, Avg
from rest_framework import viewsets, permissions, filters, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from .models import Recipe, Ingredient, Comment, Inquiry
from .serializers import (
    RecipeSerializer, CreateRecipeSerializer,
    IngredientSerializer, CommentSerializer, InquirySerializer
)


def is_admin_or_mod(user):
    if not user or not user.is_authenticated:
        return False
    return (
        user.is_staff
        or user.is_superuser
        or user.groups.filter(name__in=['Admin', 'Moderator']).exists()
    )


class IsRecipeOwnerOrStaff(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.author == request.user or is_admin_or_mod(request.user)


class IsCommentOwnerOrStaff(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.author == request.user or is_admin_or_mod(request.user)


class RecipePagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class RecipeViewSet(viewsets.ModelViewSet):
    serializer_class = RecipeSerializer
    pagination_class = RecipePagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsRecipeOwnerOrStaff]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['difficulty']
    search_fields = ['title', 'description']

    def get_queryset(self):
        qs = (
            Recipe.objects
            .select_related('author')
            .prefetch_related('recipeingredient_set__ingredient', 'favorites')
            .annotate(
                annotated_comments_count=Count('comments', distinct=True),
                annotated_average_rating=Avg('comments__rating', filter=Q(comments__rating__gt=0)),
            )
            .order_by('-created_at')
        )
        user = self.request.user
        if is_admin_or_mod(user):
            return qs
        if user.is_authenticated:
            return qs.filter(Q(is_hidden=False) | Q(author=user))
        return qs.filter(is_hidden=False)

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return CreateRecipeSerializer
        return RecipeSerializer

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def toggle_favorite(self, request, pk=None):
        recipe = self.get_object()
        user = request.user
        if user in recipe.favorites.all():
            recipe.favorites.remove(user)
            return Response({'status': 'unfavorited'})
        else:
            recipe.favorites.add(user)
            return Response({'status': 'favorited'})

    @action(detail=False, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def my_favorites(self, request):
        recipes = self.get_queryset().filter(favorites=request.user)
        page = self.paginate_queryset(recipes)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(recipes, many=True)
        return Response(serializer.data)


class IngredientViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Ingredient.objects.all()
    serializer_class = IngredientSerializer
    permission_classes = [permissions.AllowAny]


class CommentViewSet(viewsets.ModelViewSet):
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsCommentOwnerOrStaff]

    def get_queryset(self):
        queryset = Comment.objects.select_related('author', 'recipe').all().order_by('-created_at')
        recipe_id = self.request.query_params.get('recipe')
        if recipe_id:
            queryset = queryset.filter(recipe_id=recipe_id)
        return queryset

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def like(self, request, pk=None):
        comment = self.get_object()
        user = request.user
        if comment.likes.filter(id=user.id).exists():
            comment.likes.remove(user)
            liked = False
        else:
            comment.likes.add(user)
            liked = True
        return Response(
            {'liked': liked, 'likes_count': comment.likes.count()},
            status=status.HTTP_200_OK
        )


class InquiryViewSet(viewsets.ModelViewSet):
    queryset = Inquiry.objects.all()
    serializer_class = InquirySerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(reporter=self.request.user)