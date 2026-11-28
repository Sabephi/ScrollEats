import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { fetchRecipeById, toggleFavorite, type Recipe } from '../api';
import { CookingModeModal } from './CookingModeModal';
import defaultAvatar from '../assets/default_avatar.jpg';
import './RecipeDetail.css';
import * as Icon from 'lucide-react';

interface RecipeComment {
  id: string;
  authorId?: number;
  username: string;
  avatarUrl: string | null;
  text: string;
  date: string;
  likes: number;
  isLiked: boolean;
}

export const RecipeDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [unitSystem, setUnitSystem] = useState<'metric' | 'us'>('metric');
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [isHidden, setIsHidden] = useState<boolean>(false);

  const [isCookingModeOpen, setIsCookingModeOpen] = useState(false);
  const [shareTooltip, setShareTooltip] = useState(false);

  const [averageRating, setAverageRating] = useState(0);
  const [ratingCount, setRatingCount] = useState(0);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [userRatingCommentId, setUserRatingCommentId] = useState<string | null>(null);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);

  const [comments, setComments] = useState<RecipeComment[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [lastCommentTime, setLastCommentTime] = useState<number>(0);

  const [isStaffOrMod, setIsStaffOrMod] = useState<boolean>(false);
  const [userAvatarsCache, setUserAvatarsCache] = useState<Record<string, string>>({});

  const isLoggedIn = !!localStorage.getItem('access_token');
  const currentUsername = localStorage.getItem('username') || 'guest';
  const token = localStorage.getItem('access_token');

  const getFullAvatarUrl = (url: string | null) => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    return `http://127.0.0.1:8000${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const fetchAvatarForUser = async (username: string) => {
    if (!username || userAvatarsCache[username]) return;
    try {
      const res = await fetch(`/api/users/profile/${username}/`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.avatar) {
          setUserAvatarsCache((prev) => ({
            ...prev,
            [username]: getFullAvatarUrl(data.avatar) || '',
          }));
        }
      }
    } catch {
      // ignoruj błąd pobierania awatara
    }
  };

  const loadCommentsAndRatingsFromApi = async (recipeId: string) => {
    try {
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/comments/?recipe=${recipeId}&_t=${Date.now()}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data) ? data : data.results || [];
        const list = rawList.filter(
          (c: any) => Number(typeof c.recipe === 'object' ? c.recipe?.id : c.recipe) === Number(recipeId)
        );

        const ratedEntries = list.filter((c: any) => Number(c.rating) > 0);
        if (ratedEntries.length > 0) {
          const sum = ratedEntries.reduce((acc: number, c: any) => acc + Number(c.rating), 0);
          setRatingCount(ratedEntries.length);
          setAverageRating(Number((sum / ratedEntries.length).toFixed(1)));
        } else {
          setRatingCount(0);
          setAverageRating(0);
        }

        if (isLoggedIn && currentUsername) {
          const myEntry = list.find(
            (c: any) => c.author_username === currentUsername && Number(c.rating) > 0
          );
          if (myEntry) {
            setUserRating(Number(myEntry.rating));
            setUserRatingCommentId(String(myEntry.id));
          } else {
            const myAnyComment = list.find((c: any) => c.author_username === currentUsername);
            setUserRating(null);
            setUserRatingCommentId(myAnyComment ? String(myAnyComment.id) : null);
          }
        }

        const savedLikedIds: string[] = isLoggedIn
          ? JSON.parse(localStorage.getItem(`liked_comments_${currentUsername}`) || '[]')
          : [];

        const mapped: RecipeComment[] = list
          .filter((c: any) => c.content && c.content.trim().length > 0)
          .map((c: any) => {
            const cid = String(c.id);
            const hasBackendLikes = typeof c.likes_count === 'number';
            const isLikedFlag =
              typeof c.is_liked === 'boolean' ? c.is_liked : savedLikedIds.includes(cid);

            return {
              id: cid,
              authorId: c.author_id || (typeof c.author === 'number' ? c.author : undefined),
              username: c.author_username || 'Użytkownik',
              avatarUrl: null,
              text: c.content,
              date: c.created_at,
              likes: hasBackendLikes ? c.likes_count : isLikedFlag ? 1 : 0,
              isLiked: isLikedFlag,
            };
          });
        setComments(mapped);
        mapped.forEach((c) => {
          if (c.username) fetchAvatarForUser(c.username);
        });
      }
    } catch {
      setComments([]);
    }
  };

  useEffect(() => {
    if (isLoggedIn && token) {
      fetch('/api/users/profile/', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            const staffCheck =
              data.is_staff === true ||
              data.is_superuser === true ||
              data.role === 'Admin' ||
              data.role === 'Moderator';
            setIsStaffOrMod(staffCheck);

            if (data.username && data.avatar) {
              const fullUrl = getFullAvatarUrl(data.avatar);
              if (fullUrl) {
                setUserAvatarsCache((prev) => ({ ...prev, [data.username]: fullUrl }));
              }
            }
          }
        })
        .catch(() => {});
    } else {
      setIsStaffOrMod(false);
    }
  }, [isLoggedIn, token]);

  useEffect(() => {
    if (!id) return;

    setUserRating(null);
    setUserRatingCommentId(null);
    setRatingCount(0);
    setAverageRating(0);

    loadCommentsAndRatingsFromApi(id);

    fetchRecipeById(id)
      .then((data: any) => {
        setRecipe(data);
        setIsLiked(data.is_favorited === true);
        setIsHidden(data.is_hidden === true);

        if (data.author_username) {
          fetchAvatarForUser(data.author_username);
        }

        if (data.average_rating !== null && data.average_rating !== undefined) {
          setAverageRating(Number(Number(data.average_rating).toFixed(1)));
        }

        setLoading(false);
      })
      .catch(() => {
        setError('Nie udało się pobrać szczegółów przepisu lub przepis jest ukryty.');
        setLoading(false);
      });
  }, [id, currentUsername, isLoggedIn]);

  const handleLikeClick = async () => {
    if (!recipe?.id) return;
    setIsLiked(!isLiked);
    try {
      await toggleFavorite(recipe.id);
    } catch {
      setIsLiked(isLiked);
    }
  };

  const handleToggleRecipeHidden = async () => {
    if (!recipe?.id || !token) return;
    const nextHidden = !isHidden;

    try {
      const res = await fetch(`/api/recipes/${recipe.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_hidden: nextHidden }),
      });

      if (!res.ok) {
        alert(`Nie udało się zmienić widoczności przepisu (HTTP ${res.status}).`);
        return;
      }

      setIsHidden(nextHidden);
      setRecipe((prev) => (prev ? ({ ...prev, is_hidden: nextHidden } as any) : prev));
    } catch {
      alert('Błąd sieci podczas zmiany widoczności przepisu.');
    }
  };

  const handleDeleteRecipe = async () => {
    if (!recipe?.id || !token) return;
    if (!window.confirm(`Czy na pewno trwale usunąć przepis "${recipe.title}"?`)) return;

    try {
      const res = await fetch(`/api/recipes/${recipe.id}/`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok && res.status !== 204) {
        alert(`Nie udało się usunąć przepisu (HTTP ${res.status}).`);
        return;
      }

      try {
        const stored: any[] = JSON.parse(
          localStorage.getItem('scrolleats_reported_recipes') || '[]'
        );
        const updated = stored.filter((item) => Number(item.recipe_id) !== Number(recipe.id));
        localStorage.setItem('scrolleats_reported_recipes', JSON.stringify(updated));
      } catch {
        // ignoruj
      }

      navigate('/');
    } catch {
      alert('Błąd sieci podczas usuwania przepisu.');
    }
  };

  const handleReportRecipe = async () => {
    if (!isLoggedIn || !token) {
      alert('Zaloguj się, aby zgłosić przepis.');
      return;
    }
    if (!recipe?.id) return;

    const reason = window.prompt(
      'Podaj powód zgłoszenia przepisu (opcjonalnie):',
      'Naruszenie regulaminu społeczności'
    );
    if (reason === null) return;

    try {
      const storageKey = 'scrolleats_reported_recipes';
      const existing: any[] = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const numericId = Number(recipe.id);
      const alreadyReported = existing.some((item) => Number(item.recipe_id) === numericId);

      if (!alreadyReported) {
        existing.unshift({
          id: Date.now(),
          recipe_id: numericId,
          recipe_title: recipe.title || `Przepis #${recipe.id}`,
          author_username: recipe.author_username || 'Użytkownik',
          reported_by: currentUsername,
          reason: reason.trim() || 'Naruszenie regulaminu społeczności',
          created_at: new Date().toLocaleString('pl-PL'),
        });
        localStorage.setItem(storageKey, JSON.stringify(existing));
      }
    } catch {
      // ignoruj błędy localStorage
    }

    try {
      await fetch(`/api/recipes/${recipe.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_flagged: true }),
      });
    } catch {
      // fallback działa z localStorage
    }

    alert('Zgłoszenie przepisu zostało wysłane. Dziękujemy za dbanie o społeczność.');
  };

  const handleBanUser = async (targetUsername: string, targetUserId?: number) => {
    if (!isStaffOrMod || !token) return;
    if (targetUsername === currentUsername) {
      alert('Nie możesz zablokować własnego konta.');
      return;
    }
    if (!window.confirm(`Czy na pewno zablokować/usunąć użytkownika @${targetUsername}?`)) return;

    try {
      let userIdToBan = targetUserId;
      if (!userIdToBan) {
        const usersRes = await fetch('/api/users/admin/users/', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (usersRes.ok) {
          const uData = await usersRes.json();
          const list = Array.isArray(uData) ? uData : uData.results || [];
          const found = list.find((u: any) => u.username === targetUsername);
          if (found) userIdToBan = found.id;
        }
      }

      if (!userIdToBan) {
        alert(`Nie znaleziono ID użytkownika @${targetUsername}.`);
        return;
      }

      const patchRes = await fetch(`/api/users/admin/users/${userIdToBan}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: false }),
      });

      if (patchRes.ok) {
        alert(`Użytkownik @${targetUsername} został zablokowany.`);
        return;
      }

      const delRes = await fetch(`/api/users/admin/users/${userIdToBan}/`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (delRes.ok || delRes.status === 204) {
        alert(`Konto użytkownika @${targetUsername} zostało zablokowane i usunięte.`);
      } else {
        alert(`Nie udało się zablokować użytkownika (HTTP ${delRes.status}).`);
      }
    } catch {
      alert('Błąd sieci podczas blokowania użytkownika.');
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setShareTooltip(true);
    setTimeout(() => setShareTooltip(false), 2000);
  };

  const handleRate = async (rate: number) => {
    if (!isLoggedIn || !token) {
      alert('Zaloguj się, aby móc ocenić ten przepis.');
      return;
    }
    if (!recipe?.id || userRating === rate) return;

    try {
      let res: Response;
      if (userRatingCommentId) {
        res = await fetch(`/api/comments/${userRatingCommentId}/`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ rating: rate }),
        });
      } else {
        res = await fetch('/api/comments/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            recipe: recipe.id,
            content: '',
            rating: rate,
          }),
        });
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || errData.content?.[0] || `Nie udało się zapisać oceny (HTTP ${res.status}).`);
        return;
      }

      const saved = await res.json();
      if (saved?.id) {
        setUserRatingCommentId(String(saved.id));
      }
      setUserRating(rate);

      if (id) {
        await loadCommentsAndRatingsFromApi(id);
      }
    } catch {
      alert('Błąd sieci podczas zapisywania oceny.');
    }
  };

  const handlePostComment = async () => {
    if (!isLoggedIn || !token) {
      alert('Musisz być zalogowany, aby dodać komentarz.');
      return;
    }
    if (!newCommentText.trim() || !recipe?.id) return;

    const now = Date.now();
    if (now - lastCommentTime < 5000) {
      alert('Poczekaj 5 sekund przed dodaniem kolejnego komentarza.');
      return;
    }

    const dzisiaj = new Date().toDateString();
    const komentarzeDzisiaj = comments.filter(
      (c) => c.username === currentUsername && new Date(c.date).toDateString() === dzisiaj
    );

    if (komentarzeDzisiaj.length >= 10) {
      alert('Osiągnąłeś dzienny limit 10 komentarzy dla tego przepisu.');
      return;
    }

    try {
      const res = await fetch('/api/comments/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipe: recipe.id,
          content: newCommentText.trim(),
          rating: userRating || 0,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || `Nie udało się zapisać komentarza (HTTP ${res.status}).`);
        return;
      }

      const created = await res.json();
      const myAvatar = userAvatarsCache[currentUsername] || null;

      const nowyKomentarz: RecipeComment = {
        id: String(created.id),
        authorId: created.author_id,
        username: created.author_username || currentUsername,
        avatarUrl: myAvatar,
        text: created.content,
        date: created.created_at || new Date().toISOString(),
        likes: 0,
        isLiked: false,
      };

      setComments((prev) => [nowyKomentarz, ...prev]);
      setNewCommentText('');
      setLastCommentTime(now);
      if (id) {
        loadCommentsAndRatingsFromApi(id);
      }
    } catch {
      alert('Błąd połączenia z serwerem podczas dodawania komentarza.');
    }
  };

  const handleLikeComment = async (commentId: string) => {
    if (!isLoggedIn || !token) {
      alert('Zaloguj się, aby móc polubić komentarz.');
      return;
    }

    const target = comments.find((c) => c.id === commentId);
    if (!target) return;

    const optimisticLiked = !target.isLiked;
    const optimisticLikes = optimisticLiked ? target.likes + 1 : Math.max(0, target.likes - 1);

    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId ? { ...c, isLiked: optimisticLiked, likes: optimisticLikes } : c
      )
    );

    const savedLikedIds: string[] = JSON.parse(
      localStorage.getItem(`liked_comments_${currentUsername}`) || '[]'
    );
    const updatedLocal = optimisticLiked
      ? Array.from(new Set([...savedLikedIds, commentId]))
      : savedLikedIds.filter((cid) => cid !== commentId);
    localStorage.setItem(`liked_comments_${currentUsername}`, JSON.stringify(updatedLocal));

    try {
      const res = await fetch(`/api/comments/${commentId}/like/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.ok) {
        const data = await res.json();
        setComments((prev) =>
          prev.map((c) =>
            c.id === commentId
              ? {
                  ...c,
                  isLiked: Boolean(data.liked),
                  likes: typeof data.likes_count === 'number' ? data.likes_count : optimisticLikes,
                }
              : c
          )
        );
      }
    } catch {
      // zostaw stan optymistyczny z localStorage
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm('Czy na pewno chcesz usunąć ten komentarz?')) return;

    try {
      const res = await fetch(`/api/comments/${commentId}/`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok || res.status === 204 || res.status === 404) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
        try {
          const stored: any[] = JSON.parse(
            localStorage.getItem('scrolleats_reported_comments') || '[]'
          );
          const updated = stored.filter((item) => Number(item.comment_id) !== Number(commentId));
          localStorage.setItem('scrolleats_reported_comments', JSON.stringify(updated));
        } catch {
          // ignoruj
        }
        if (id) {
          loadCommentsAndRatingsFromApi(id);
        }
      } else {
        alert(`Nie udało się usunąć komentarza (HTTP ${res.status}).`);
      }
    } catch {
      alert('Błąd sieci podczas usuwania komentarza.');
    }
  };

  const handleReportComment = async (comment: RecipeComment) => {
    if (!isLoggedIn || !token) {
      alert('Zaloguj się, aby zgłosić komentarz.');
      return;
    }

    const reason = window.prompt(
      'Podaj powód zgłoszenia komentarza (opcjonalnie):',
      'Naruszenie regulaminu społeczności'
    );
    if (reason === null) return;

    try {
      const storageKey = 'scrolleats_reported_comments';
      const existing: any[] = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const numericId = Number(comment.id);
      const alreadyReported = existing.some((item) => Number(item.comment_id) === numericId);

      if (!alreadyReported) {
        existing.unshift({
          id: Date.now(),
          comment_id: numericId,
          recipe_id: Number(recipe?.id || id),
          recipe_title: recipe?.title || `Przepis #${id}`,
          author_username: comment.username,
          content: comment.text,
          reported_by: currentUsername,
          reason: reason.trim() || 'Naruszenie regulaminu społeczności',
          created_at: new Date().toLocaleString('pl-PL'),
        });
        localStorage.setItem(storageKey, JSON.stringify(existing));
      }
    } catch {
      // ignoruj błędy localStorage
    }

    try {
      await fetch(`/api/comments/${comment.id}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_flagged: true }),
      });
    } catch {
      // fallback działa z localStorage
    }

    alert('Zgłoszenie zostało wysłane. Dziękujemy za dbanie o społeczność.');
  };

  const timeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Przed chwilą';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min temu`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} godz. temu`;
    return `${Math.floor(diffInSeconds / 86400)} dni temu`;
  };

  const formatAmount = (amount: number, unit: string) => {
    const u = (unit || '').toLowerCase().trim();

    if (unitSystem === 'metric') {
      if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') {
        const grams = amount * 453.592;
        return grams >= 1000 ? `${(grams / 1000).toFixed(1)} kg` : `${Math.round(grams)} g`;
      }
      if (u === 'oz' || u === 'ounce' || u === 'ounces') return `${Math.round(amount * 28.3495)} g`;
      if (u === 'c') return `${amount} cup`;
      if (u === 't' || u === 'tsp') return `${amount} teaspoon(s)`;
      if (u === 'tbsp' || u === 'tablespoon' || u === 'tbs') return `${amount} tablespoon(s)`;
      if (u === 'szt') return `${amount} pcs`;

      return `${amount} ${unit}`;
    }

    if (u === 'g' || u === 'gram' || u === 'gramy') return `${(amount * 0.035274).toFixed(1)} oz`;
    if (u === 'ml' || u === 'mililitrów') return `${(amount * 0.033814).toFixed(1)} fl oz`;
    if (u === 'szt') return `${amount} pcs`;

    return `${amount} ${unit}`;
  };

  if (loading) return <div className="status-msg">Ładowanie przepisu...</div>;
  if (error || !recipe) return <div className="status-msg error">{error || 'Nie znaleziono przepisu.'}</div>;

  const authorName = recipe.author_username || '';
  const isRecipeOwner = isLoggedIn && authorName === currentUsername;
  const canManageRecipe = isRecipeOwner || isStaffOrMod;

  if (isHidden && !canManageRecipe) {
    return (
      <div className="status-msg error">
        Ten przepis został ukryty przez autora lub moderatora i jest obecnie niedostępny.
      </div>
    );
  }

  const totalGrams = (recipe.protein || 0) + (recipe.carbs || 0) + (recipe.fat || 0) || 1;
  const proteinPct = Math.round(((recipe.protein || 0) / totalGrams) * 100);
  const carbsPct = Math.round(((recipe.carbs || 0) / totalGrams) * 100);
  const fatPct = Math.round(((recipe.fat || 0) / totalGrams) * 100);

  const recipeImage = recipe.get_image || recipe.image_url;

  const rawAuthorAvatar = (recipe as any).author_avatar || (recipe as any).author?.avatar || null;
  const authorAvatarUrl =
    (authorName && userAvatarsCache[authorName]) || getFullAvatarUrl(rawAuthorAvatar) || defaultAvatar;

  if (authorName && !userAvatarsCache[authorName]) {
    fetchAvatarForUser(authorName);
  }

  const modalSteps = (recipe.instructions || []).map((step, index) => {
    const isObject = typeof step === 'object' && step !== null;
    const stepText = isObject ? (step as any).text : step;
    return { title: `Krok ${index + 1}`, description: stepText };
  });

  const modalIngredients = (recipe.ingredients || []).map((item) => {
    const ingredientName =
      typeof item.ingredient === 'object' && item.ingredient !== null
        ? (item.ingredient as any).name
        : (item as any).ingredient_name || item.ingredient || 'Składnik';
    return { id: item.id, name: ingredientName, amount: formatAmount(item.amount, item.unit) };
  });

  return (
    <div className="recipe-page">
      <div className="recipe-container">
        <section className="hero-section">
          <div className="hero-left">
            <div className="tags-row">
              <span className="badge-green">100% CLEAN EATING</span>
              {isHidden && canManageRecipe && (
                <span className="rating-badge hidden-recipe-badge">
                  UKRYTY PRZEPIS
                </span>
              )}
              {ratingCount > 0 && (
                <span className="rating-badge">
                  ★ {averageRating} ({ratingCount})
                </span>
              )}
            </div>

            <h1 className="hero-title">{recipe.title}</h1>
            <p className="hero-description">{recipe.description}</p>

            <div className="meta-info-row">
              <div className="meta-item">
                <span className="meta-label">Created By</span>
                <Link to={`/profile/${authorName}`} className="author-box">
                  <div className="avatar author-avatar-wrapper">
                    <img
                      src={authorAvatarUrl}
                      alt={authorName || 'Chef'}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = defaultAvatar;
                      }}
                    />
                  </div>
                  <span className="meta-value author-name-text">{authorName || 'Chef'}</span>
                </Link>
              </div>

              <div className="meta-item">
                <span className="meta-label">Time</span>
                <span className="meta-value">{recipe.prep_time} Mins</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Difficulty</span>
                <span className="meta-value">{recipe.difficulty || 'Medium'}</span>
              </div>
            </div>

            <div className="action-buttons-row">
              <button
                className="btn-primary-green primary-green"
                onClick={() => setIsCookingModeOpen(true)}
              >
                <span className="icon">
                  <Icon.ChefHat size={18} />
                </span>{' '}
                Start Cooking
              </button>

              <button
                className={`btn-icon ${isLiked ? 'is-liked' : ''}`}
                onClick={handleLikeClick}
              >
                <Icon.Heart size={18} />
              </button>

              <div className="share-wrapper">
                <button className="btn-icon" onClick={handleShare}>
                  <Icon.Share2 size={18} />
                </button>
                {shareTooltip && <span className="share-tooltip">Skopiowano!</span>}
              </div>

              {!isRecipeOwner && (
                <button
                  className="btn-icon"
                  onClick={handleReportRecipe}
                  disabled={!isLoggedIn}
                  title={!isLoggedIn ? 'Zaloguj się, aby zgłosić przepis' : 'Zgłoś przepis'}
                >
                  <Icon.Flag size={18} />
                </button>
              )}
            </div>

            {(canManageRecipe || (isStaffOrMod && authorName && authorName !== currentUsername)) && (
              <div className="action-buttons-row admin-actions-row">
                {canManageRecipe && (
                  <>
                    <button
                      className="btn-icon"
                      onClick={handleToggleRecipeHidden}
                      title={isHidden ? 'Opublikuj przepis (odkryj)' : 'Ukryj przepis'}
                    >
                      {isHidden ? <Icon.Eye size={18} className="icon-emerald" /> : <Icon.EyeOff size={18} />}
                    </button>

                    <button
                      className="btn-icon"
                      onClick={handleDeleteRecipe}
                      title="Usuń przepis"
                    >
                      <Icon.Trash2 size={18} className="icon-red" />
                    </button>
                  </>
                )}

                {isStaffOrMod && authorName && authorName !== currentUsername && (
                  <button
                    className="btn-icon"
                    onClick={() => handleBanUser(authorName, (recipe as any).author)}
                    title={`Zablokuj twórcę przepisu (@${authorName})`}
                  >
                    <Icon.Ban size={18} className="icon-amber" />
                  </button>
                )}
              </div>
            )}

            <div className="rating-banner-container">
              <div className="rating-banner-left">
                <div className="rating-icon-circle">
                  <Icon.Star size={20} />
                </div>
                <div className="rating-texts">
                  <h4>Rate this Recipe</h4>
                  <p>Have you tried this dish? Share your rating</p>
                </div>
              </div>
              <div className="rating-banner-right">
                <div className="stars-container">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const isFilled = star <= (hoveredStar !== null ? hoveredStar : userRating || 0);
                    return (
                      <Icon.Star
                        key={star}
                        size={20}
                        className={`rating-star-icon ${isLoggedIn ? 'interactive' : 'disabled'} ${
                          hoveredStar === star ? 'hovered' : ''
                        } ${!isLoggedIn && userRating === null ? 'unrated-guest' : ''} ${
                          isFilled ? 'filled' : ''
                        }`}
                        onMouseEnter={() => setHoveredStar(star)}
                        onMouseLeave={() => setHoveredStar(null)}
                        onClick={() => handleRate(star)}
                      />
                    );
                  })}
                </div>
                <div className="tap-to-rate">
                  <span>TAP TO</span>
                  <span>RATE</span>
                </div>
              </div>
            </div>
          </div>

          <div className="hero-right">
            <div className="main-image-wrapper">
              {recipeImage ? (
                <img src={recipeImage} alt={recipe.title} />
              ) : (
                <div className="main-image-placeholder">Brak zdjęcia przepisu</div>
              )}
            </div>
          </div>
        </section>

        <section className="nutrition-section">
          <div className="nutrition-header">
            <h2>Nutritional Profile</h2>
            <span className="target-aligned">Target Aligned</span>
          </div>
          <p className="subtext">Data below broken down per single serving</p>

          <div className="macro-cards-grid">
            <div className="macro-box">
              <Icon.Flame className="macro-icon primary-color" size={20} />
              <span className="macro-num">{recipe.calories}</span>
              <span className="macro-name">Calories</span>
            </div>
            <div className="macro-box">
              <Icon.Dumbbell className="macro-icon blue-color" size={20} />
              <span className="macro-num">{recipe.protein}g</span>
              <span className="macro-name">Protein</span>
            </div>
            <div className="macro-box">
              <Icon.Wheat className="macro-icon orange-color" size={20} />
              <span className="macro-num">{recipe.carbs}g</span>
              <span className="macro-name">Carbs</span>
            </div>
            <div className="macro-box">
              <Icon.Droplet className="macro-icon yellow-color" size={20} />
              <span className="macro-num">{recipe.fat}g</span>
              <span className="macro-name">Fats</span>
            </div>

            <div className="macro-box macro-chart">
              <div className="chart-container">
                <div className="bar-wrapper">
                  <div className="bar-track">
                    <progress
                      className="macro-bar-progress blue"
                      value={Math.min(100, Math.max(7, proteinPct))}
                      max={100}
                      title={`Białko: ${recipe.protein}g (${proteinPct}%)`}
                    />
                  </div>
                  <span className="bar-label">PROT</span>
                </div>
                <div className="bar-wrapper">
                  <div className="bar-track">
                    <progress
                      className="macro-bar-progress orange"
                      value={Math.min(100, Math.max(7, carbsPct))}
                      max={100}
                      title={`Węglowodany: ${recipe.carbs}g (${carbsPct}%)`}
                    />
                  </div>
                  <span className="bar-label">CARB</span>
                </div>
                <div className="bar-wrapper">
                  <div className="bar-track">
                    <progress
                      className="macro-bar-progress yellow"
                      value={Math.min(100, Math.max(7, fatPct))}
                      max={100}
                      title={`Tłuszcze: ${recipe.fat}g (${fatPct}%)`}
                    />
                  </div>
                  <span className="bar-label">FAT</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="recipe-content-layout">
          <section className="steps-column">
            <div className="steps-header">
              <h2>Cooking Steps</h2>
              <span className="estimated-time">ESTIMATED {recipe.prep_time} MINS ACTIVE</span>
            </div>

            <div className="steps-list">
              {recipe.instructions && recipe.instructions.length > 0 ? (
                recipe.instructions.map((step, index) => {
                  const isObject = typeof step === 'object' && step !== null;
                  const stepText = isObject ? (step as any).text : step;
                  const stepImage = isObject ? (step as any).image : null;

                  return (
                    <div key={index} className="step-card">
                      <div className="step-num-badge">{String(index + 1).padStart(2, '0')}</div>
                      <div className="step-content">
                        <h3>Step {index + 1}</h3>
                        <p>{stepText}</p>
                        {stepImage && (
                          <div className="step-image-container">
                            <img src={stepImage} alt={`Step ${index + 1}`} className="step-image" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="no-steps-msg">Brak szczegółowych kroków dla tego przepisu.</p>
              )}
            </div>
          </section>

          <aside className="sidebar-column">
            <div className="allergen-card">
              <div className="allergen-title">
                <span className="red-dot"></span> ALLERGEN ALERT
              </div>
              <p>
                This recipe contains <strong>Soy, Gluten, and Shellfish</strong>. For a gluten-free
                alternative, replace soy sauce with Tamari and oyster sauce with vegan mushroom
                sauce.
              </p>
            </div>

            <div className="ingredients-card">
              <div className="ingredients-header">
                <h3>Ingredients</h3>
                <div className="toggle-group">
                  <div className={`toggle-slider ${unitSystem === 'us' ? 'is-us' : ''}`} />
                  <button
                    className={`toggle-btn ${unitSystem === 'metric' ? 'active' : ''}`}
                    onClick={() => setUnitSystem('metric')}
                  >
                    Metric
                  </button>
                  <button
                    className={`toggle-btn ${unitSystem === 'us' ? 'active' : ''}`}
                    onClick={() => setUnitSystem('us')}
                  >
                    US
                  </button>
                </div>
              </div>

              <ul className="ingredients-checklist">
                {recipe.ingredients && recipe.ingredients.length > 0 ? (
                  recipe.ingredients.map((item) => {
                    const ingredientName =
                      typeof item.ingredient === 'object' && item.ingredient !== null
                        ? (item.ingredient as any).name
                        : (item as any).ingredient_name || item.ingredient || 'Składnik';

                    return (
                      <li key={item.id} className="checklist-item">
                        <label className="checkbox-container">
                          <input type="checkbox" />
                          <span className="custom-circle"></span>
                          <span className="ing-name">{ingredientName}</span>
                        </label>
                        <span key={unitSystem} className="ing-amount animate-fade">
                          {formatAmount(item.amount, item.unit)}
                        </span>
                      </li>
                    );
                  })
                ) : (
                  <p className="empty-ingredients-msg">Brak składników.</p>
                )}
              </ul>
            </div>
          </aside>
        </div>

        <section className="community-section">
          <h2>
            Community <span className="badge-count">{comments.length} Reviews</span>
          </h2>

          <div className="comment-input-box">
            <input
              type="text"
              placeholder={isLoggedIn ? 'Dzień dobry...' : 'Zaloguj się, aby dodać komentarz...'}
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              disabled={!isLoggedIn}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePostComment();
              }}
            />
            <button
              className="btn-post"
              onClick={handlePostComment}
              disabled={!isLoggedIn || !newCommentText.trim()}
            >
              Post
            </button>
          </div>

          <div className="comments-list">
            {comments.length === 0 ? (
              <p className="empty-comments-msg">
                Brak komentarzy. Bądź pierwszym, który oceni ten przepis!
              </p>
            ) : (
              comments.map((c) => {
                const canDelete = isLoggedIn && (c.username === currentUsername || isStaffOrMod);

                const commentAuthorAvatar =
                  userAvatarsCache[c.username] || getFullAvatarUrl(c.avatarUrl) || defaultAvatar;
                if (c.username && !userAvatarsCache[c.username]) {
                  fetchAvatarForUser(c.username);
                }

                return (
                  <div className="comment-item" key={c.id}>
                    <Link to={`/profile/${c.username}`} className="comment-avatar-link">
                      <img
                        src={commentAuthorAvatar}
                        alt={c.username}
                        className="comment-avatar-img"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = defaultAvatar;
                        }}
                      />
                    </Link>

                    <div className="comment-body">
                      <div className="comment-author">
                        <Link to={`/profile/${c.username}`} className="comment-author-name">
                          <strong>{c.username}</strong>
                        </Link>
                        <span className="comment-time">{timeAgo(c.date)}</span>
                      </div>

                      <p className="comment-text">{c.text}</p>

                      <div className="comment-actions">
                        <button
                          className={`btn-comment-action ${c.isLiked ? 'liked' : ''}`}
                          onClick={() => handleLikeComment(c.id)}
                          disabled={!isLoggedIn}
                          title={!isLoggedIn ? 'Zaloguj się, aby polubić' : ''}
                        >
                          <Icon.Heart size={14} />
                          {c.likes}
                        </button>

                        <button
                          className="btn-comment-action"
                          onClick={() => handleReportComment(c)}
                          disabled={!isLoggedIn}
                          title={!isLoggedIn ? 'Zaloguj się, aby zgłosić' : 'Zgłoś komentarz'}
                        >
                          <Icon.Flag size={14} /> Zgłoś
                        </button>

                        {canDelete && (
                          <button
                            className="btn-comment-action delete"
                            onClick={() => handleDeleteComment(c.id)}
                            title="Usuń komentarz"
                          >
                            <Icon.Trash2 size={14} /> Usuń
                          </button>
                        )}

                        {isStaffOrMod && c.username !== currentUsername && (
                          <button
                            className="btn-comment-action delete"
                            onClick={() => handleBanUser(c.username, c.authorId)}
                            title={`Zablokuj użytkownika @${c.username}`}
                          >
                            <Icon.Ban size={14} /> Zablokuj
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <CookingModeModal
        isOpen={isCookingModeOpen}
        onClose={() => setIsCookingModeOpen(false)}
        recipeId={recipe.id}
        recipeTitle={recipe.title}
        recipeImage={recipe.get_image || recipe.image_url || ''}
        prepTime={recipe.prep_time}
        calories={recipe.calories}
        category={recipe.category}
        steps={modalSteps}
        ingredients={modalIngredients}
      />
    </div>
  );
};

export default RecipeDetail;