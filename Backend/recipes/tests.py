from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Recipe

User = get_user_model()


class RecipeModelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='tester_model',
            password='StrongPassword123!'
        )

    def test_recipe_creation_and_defaults(self):
        recipe = Recipe.objects.create(
            author=self.user,
            title='Owsianka białkowa z owocami',
            prep_time=10,
            calories=450,
            protein=32
        )
        self.assertEqual(str(recipe), 'Owsianka białkowa z owocami')
        self.assertEqual(recipe.difficulty, 'beginner')
        self.assertFalse(recipe.is_hidden)


class RecipeAPIIntegrationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='author_user',
            password='StrongPassword123!'
        )
        self.other_user = User.objects.create_user(
            username='other_user',
            password='StrongPassword123!'
        )

        for i in range(1, 16):
            Recipe.objects.create(
                author=self.user,
                title=f'Przepis testowy {i}',
                description='Opis dania testowego',
                prep_time=15 + i,
                difficulty='advanced' if i % 2 == 0 else 'beginner',
                calories=300 + i * 10
            )

    def test_infinite_scroll_pagination(self):
        response_page_1 = self.client.get('/api/recipes/?page=1')
        self.assertEqual(response_page_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_page_1.data['count'], 15)
        self.assertEqual(len(response_page_1.data['results']), 10)
        self.assertIsNotNone(response_page_1.data['next'])

        response_page_2 = self.client.get('/api/recipes/?page=2')
        self.assertEqual(response_page_2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response_page_2.data['results']), 5)
        self.assertIsNone(response_page_2.data['next'])

    def test_hidden_recipe_visibility_rules(self):
        hidden_recipe = Recipe.objects.create(
            author=self.user,
            title='Ukryty szkic przepisu',
            prep_time=20,
            is_hidden=True
        )

        anon_response = self.client.get('/api/recipes/?page_size=50')
        anon_titles = [item['title'] for item in anon_response.data['results']]
        self.assertNotIn(hidden_recipe.title, anon_titles)

        self.client.force_authenticate(user=self.user)
        author_response = self.client.get('/api/recipes/?page_size=50')
        author_titles = [item['title'] for item in author_response.data['results']]
        self.assertIn(hidden_recipe.title, author_titles)

    def test_filter_by_difficulty_and_search(self):
        Recipe.objects.create(
            author=self.user,
            title='Kurczak teriyaki z ryżem',
            description='Szybki obiad azjatycki',
            prep_time=25,
            difficulty='medium'
        )
        response = self.client.get('/api/recipes/?difficulty=medium&search=teriyaki')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(response.data['results'][0]['title'], 'Kurczak teriyaki z ryżem')

    def test_unauthenticated_recipe_creation_rejected(self):
        payload = {'title': 'Nieautoryzowany przepis', 'prep_time': 15}
        response = self.client.post('/api/recipes/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_jwt_login_and_toggle_favorite(self):
        token_response = self.client.post(
            '/api/token/',
            {'username': 'author_user', 'password': 'StrongPassword123!'},
            format='json'
        )
        self.assertEqual(token_response.status_code, status.HTTP_200_OK)
        access_token = token_response.data['access']

        recipe = Recipe.objects.first()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')
        fav_response = self.client.post(f'/api/recipes/{recipe.id}/toggle_favorite/')
        self.assertEqual(fav_response.status_code, status.HTTP_200_OK)
        self.assertEqual(fav_response.data['status'], 'favorited')
        self.assertTrue(recipe.favorites.filter(id=self.user.id).exists())

    def test_non_owner_cannot_delete_recipe(self):
        recipe = Recipe.objects.filter(author=self.user).first()
        self.client.force_authenticate(user=self.other_user)
        response = self.client.delete(f'/api/recipes/{recipe.id}/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)