import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Check, 
  Edit3, 
  Share2, 
  Plus, 
  Bookmark, 
  ChefHat,
  Clock, 
  Heart,
  History,
  MapPin,
  Eye,
  EyeOff,
  Folder,
  ArrowLeft,
  Flame,
  RotateCcw,
  Trash2,
  Ban,
  Shield,
  Flag
} from 'lucide-react';
import { fetchFavorites, toggleFavorite, fetchRecipes, type Recipe } from '../api';
import defaultAvatar from '../assets/default_avatar.jpg';
import './UserProfile.css';

interface UserProfileData {
  id: number;
  username: string;
  email?: string;
  role?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  first_name: string;
  last_name: string;
  bio: string;
  country: string;
  city: string;
  avatar: string | null;
  recipes_count: number;
  saved_count: number;
  is_favorites_public: boolean;
  is_collections_public: boolean;
  is_history_public: boolean;
  is_my_recipes_public: boolean;
}

interface CustomCollection {
  id: string;
  name: string;
  recipes: Recipe[];
}

interface CookedHistoryItem {
  id: number;
  title: string;
  image?: string;
  prep_time?: number;
  calories?: number;
  category?: string;
  cookedAt: string;
}

export const UserProfile: React.FC = () => {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'favorites' | 'collections' | 'history' | 'myRecipes'>('favorites');
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [favoriteRecipes, setFavoriteRecipes] = useState<Recipe[]>([]);
  const [loadingFavorites, setLoadingFavorites] = useState(false);
  const [showAllFavorites, setShowAllFavorites] = useState(false);
  
  const [myRecipes, setMyRecipes] = useState<Recipe[]>([]);
  const [allRecipesCache, setAllRecipesCache] = useState<Recipe[]>([]);
  const [cookedHistory, setCookedHistory] = useState<CookedHistoryItem[]>([]);
  
  const [isEditing, setIsEditing] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [editForm, setEditForm] = useState({
    first_name: '',
    last_name: '',
    bio: '',
    city: '',
    country: ''
  });

  const [isOwnProfile, setIsOwnProfile] = useState<boolean>(false);
  const [isStaffOrMod, setIsStaffOrMod] = useState<boolean>(false);

  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  
  const [isAddingRecipes, setIsAddingRecipes] = useState(false);
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<number[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setIsStaffOrMod(false);
      return;
    }

    fetch('/api/users/profile/', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((me) => {
        if (me) {
          const staffCheck =
            me.is_staff === true ||
            me.is_superuser === true ||
            me.role === 'Admin' ||
            me.role === 'Moderator';
          setIsStaffOrMod(staffCheck);
        } else {
          setIsStaffOrMod(false);
        }
      })
      .catch(() => setIsStaffOrMod(false));
  }, []);

  useEffect(() => {
    if (profile && collections.length > 0) {
      localStorage.setItem(`mock_collections_${profile.username}`, JSON.stringify(collections));
    }
  }, [collections, profile]);

  const toggleSectionPrivacy = async (dbField: keyof UserProfileData) => {
    if (!profile) return;
    
    const newValue = !profile[dbField];
    setProfile({ ...profile, [dbField]: newValue } as UserProfileData);

    const token = localStorage.getItem('access_token');
    try {
      const response = await fetch('/api/users/profile/', {
        method: 'PATCH',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json' 
        },
        body: JSON.stringify({ [dbField]: newValue }),
      });

      if (!response.ok) throw new Error('Błąd podczas zapisywania widoczności.');
    } catch (err) {
      console.error(err);
      setProfile({ ...profile, [dbField]: !newValue } as UserProfileData);
    }
  };

  useEffect(() => {
    const fetchProfileData = async () => {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('access_token');
      const loggedInUsername = localStorage.getItem('username');

      try {
        let response;
        if (username) {
          response = await fetch(`/api/users/profile/${username}/`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {},
          });

          if (response.status === 401) {
            localStorage.removeItem('access_token');
            localStorage.removeItem('refresh_token');
            localStorage.removeItem('username');
            window.location.reload(); 
            return;
          }
        } else {
          if (!token) {
            navigate('/auth');
            return;
          }
          response = await fetch('/api/users/profile/', {
            headers: { 'Authorization': `Bearer ${token}` },
          });
        }

        if (response.status === 401 && !username) {
          localStorage.removeItem('access_token');
          localStorage.removeItem('username');
          navigate('/auth');
          return;
        }

        if (!response.ok) throw new Error('Nie udało się pobrać profilu.');
        const data: UserProfileData = await response.json();
        setProfile(data);

        try {
          const savedCooked = localStorage.getItem(`cooked_history_${data.username}`);
          if (savedCooked) {
            const parsedCooked = JSON.parse(savedCooked);
            setCookedHistory(Array.isArray(parsedCooked) ? parsedCooked : []);
          } else {
            setCookedHistory([]);
          }
        } catch {
          setCookedHistory([]);
        }

        const savedCollections = localStorage.getItem(`mock_collections_${data.username}`);
        if (savedCollections) {
          setCollections(JSON.parse(savedCollections));
        } else {
          setCollections([]);
        }

        let checkOwn = false;
        if (!username && token) {
          checkOwn = true;
          localStorage.setItem('username', data.username);
          navigate(`/profile/${data.username}`, { replace: true });
        } else if (token && loggedInUsername && loggedInUsername.toLowerCase() === data.username.toLowerCase()) {
          checkOwn = true;
        }
        setIsOwnProfile(checkOwn);

        if (checkOwn) {
          const ownStaffCheck =
            data.is_staff === true ||
            data.is_superuser === true ||
            data.role === 'Admin' ||
            data.role === 'Moderator';
          if (ownStaffCheck) {
            setIsStaffOrMod(true);
          }
        }

        try {
          const allRecipesData = await fetchRecipes(1);
          const recipesArray = Array.isArray(allRecipesData) ? allRecipesData : (allRecipesData.results || []);
          setAllRecipesCache(recipesArray);
          const userRecipes = recipesArray.filter(
            (recipe: any) => recipe.author_username?.toLowerCase() === data.username.toLowerCase()
          );
          setMyRecipes(userRecipes);
        } catch (e) {
          setMyRecipes([]);
        }

        setLoadingFavorites(true);
        if (checkOwn) {
          try {
            const favData = await fetchFavorites(1);
            const favArray = Array.isArray(favData) ? favData : (favData.results || []);
            setFavoriteRecipes(favArray);
          } catch {
            setFavoriteRecipes([]);
          } finally {
            setLoadingFavorites(false);
          }
        } else {
          if (data.is_favorites_public) {
            try {
              const res = await fetch(`/api/users/profile/${data.username}/favorites/`);
              if (res.ok) {
                const favData = await res.json();
                const favArray = Array.isArray(favData) ? favData : (favData.results || []);
                setFavoriteRecipes(favArray); 
              } else {
                setFavoriteRecipes([]);
              }
            } catch {
              setFavoriteRecipes([]);
            } finally {
              setLoadingFavorites(false);
            }
          } else {
            setLoadingFavorites(false);
            setFavoriteRecipes([]); 
          }
        }

      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, [username, navigate]);

  const handleDeleteOwnAccount = async () => {
    if (!profile || !isOwnProfile || isStaffOrMod) return;
    const token = localStorage.getItem('access_token');
    if (!token) return;

    const confirmation = window.prompt(
      `Ta operacja trwale usunie Twoje konto (@${profile.username}), wszystkie przepisy oraz komentarze.\nAby potwierdzić, wpisz swoją nazwę użytkownika (${profile.username}):`
    );

    if (confirmation !== profile.username) {
      if (confirmation !== null) {
        alert('Wpisana nazwa użytkownika nie zgadza się. Anulowano usuwanie konta.');
      }
      return;
    }

    try {
      const res = await fetch('/api/users/profile/', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok && res.status !== 204) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.detail || `Nie udało się usunąć konta (HTTP ${res.status}).`);
        return;
      }

      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('username');
      localStorage.removeItem('user_is_staff_or_mod');
      alert('Twoje konto zostało trwale usunięte.');
      navigate('/auth');
      window.location.reload();
    } catch {
      alert('Błąd sieci podczas usuwania konta.');
    }
  };

  const handleShareProfile = () => {
    navigator.clipboard.writeText(window.location.href);
    alert('Skopiowano link do profilu do schowka!');
  };

  const handleReportProfile = () => {
    const token = localStorage.getItem('access_token');
    const currentUsername = localStorage.getItem('username') || 'guest';

    if (!token) {
      alert('Zaloguj się, aby zgłosić profil.');
      return;
    }
    if (!profile || isOwnProfile) return;

    const reason = window.prompt(
      'Podaj powód zgłoszenia profilu (opcjonalnie):',
      'Naruszenie regulaminu społeczności'
    );
    if (reason === null) return;

    try {
      const storageKey = 'scrolleats_reported_profiles';
      const existing: any[] = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const numericId = Number(profile.id);
      const alreadyReported = existing.some(
        (item) =>
          (numericId > 0 && Number(item.user_id) === numericId) ||
          item.username === profile.username
      );

      if (!alreadyReported) {
        existing.unshift({
          id: Date.now(),
          user_id: numericId,
          username: profile.username,
          reported_by: currentUsername,
          reason: reason.trim() || 'Naruszenie regulaminu społeczności',
          created_at: new Date().toLocaleString('pl-PL'),
        });
        localStorage.setItem(storageKey, JSON.stringify(existing));
      }
    } catch {
      // ignoruj błędy localStorage
    }

    alert('Zgłoszenie profilu zostało wysłane. Dziękujemy za dbanie o społeczność.');
  };

  const handleBanProfileUser = async () => {
    if (!profile || isOwnProfile || !isStaffOrMod) return;
    const token = localStorage.getItem('access_token');
    if (!token) return;

    if (
      !window.confirm(
        `Czy na pewno zbanować i trwale usunąć konto użytkownika @${profile.username} (#${profile.id})?`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/users/admin/users/${profile.id}/`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok && res.status !== 204) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || errData.detail || `Nie udało się zbanować użytkownika (HTTP ${res.status}).`);
        return;
      }

      try {
        const stored: any[] = JSON.parse(
          localStorage.getItem('scrolleats_reported_profiles') || '[]'
        );
        const updated = stored.filter(
          (item) => Number(item.user_id) !== Number(profile.id) && item.username !== profile.username
        );
        localStorage.setItem('scrolleats_reported_profiles', JSON.stringify(updated));
      } catch {
        // ignoruj
      }

      alert(`Użytkownik @${profile.username} został zbanowany i usunięty.`);
      navigate('/');
    } catch {
      alert('Błąd sieci podczas banowania użytkownika.');
    }
  };

  const handleEditClick = () => {
    if (profile) {
      setEditForm({
        first_name: profile.first_name || '',
        last_name: profile.last_name || '',
        bio: profile.bio || '',
        city: profile.city || '',
        country: profile.country || ''
      });
      setAvatarFile(null);
      setIsEditing(true);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('access_token');
    
    const formData = new FormData();
    formData.append('first_name', editForm.first_name);
    formData.append('last_name', editForm.last_name);
    formData.append('bio', editForm.bio);
    formData.append('city', editForm.city);
    formData.append('country', editForm.country);
    
    if (avatarFile) {
      formData.append('avatar', avatarFile);
    }
    
    try {
      const response = await fetch('/api/users/profile/', {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData,
      });

      if (!response.ok) throw new Error('Błąd podczas zapisywania profilu');

      const updatedProfile = await response.json();
      setProfile(updatedProfile);
      setIsEditing(false);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleEditChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setEditForm({ ...editForm, [e.target.name]: e.target.value });
  };

  const handleRemoveFavorite = async (e: React.MouseEvent, recipeId?: number) => {
    e.stopPropagation();
    if (!recipeId) return;
    
    const previousFavorites = [...favoriteRecipes];
    setFavoriteRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    setProfile((prev) =>
      prev ? { ...prev, saved_count: Math.max(0, (prev.saved_count || 1) - 1) } : prev
    );

    try {
      await toggleFavorite(recipeId);
    } catch (err) {
      setFavoriteRecipes(previousFavorites);
      setProfile((prev) =>
        prev ? { ...prev, saved_count: (prev.saved_count || 0) + 1 } : prev
      );
    }
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    
    const newCollection: CustomCollection = {
      id: Date.now().toString(),
      name: newFolderName,
      recipes: []
    };
    
    setCollections([...collections, newCollection]);
    setNewFolderName('');
    setIsCreatingFolder(false);
  };

  const handleSaveRecipesToFolder = () => {
    if (!activeCollectionId) return;
    
    const selectedRecipesObjects = favoriteRecipes.filter(r => r.id !== undefined && selectedRecipeIds.includes(r.id));
    
    setCollections(prev => prev.map(col => {
      if (col.id === activeCollectionId) {
        const existingIds = col.recipes.map(r => r.id);
        const newUnique = selectedRecipesObjects.filter(r => !existingIds.includes(r.id));
        return { ...col, recipes: [...col.recipes, ...newUnique] };
      }
      return col;
    }));
    
    setIsAddingRecipes(false);
    setSelectedRecipeIds([]);
  };

  const toggleRecipeSelection = (recipeId?: number) => {
    if (recipeId === undefined) return;
    setSelectedRecipeIds(prev => 
      prev.includes(recipeId) 
        ? prev.filter(id => id !== recipeId)
        : [...prev, recipeId]
    );
  };

  const activeCollectionObj = collections.find(c => c.id === activeCollectionId);

  const hasMoreFavorites = favoriteRecipes.length > 6 && !showAllFavorites;
  const displayedFavorites = showAllFavorites
    ? favoriteRecipes
    : hasMoreFavorites
    ? favoriteRecipes.slice(0, 5)
    : favoriteRecipes.slice(0, 6);

  if (loading) return <div className="profile-status-msg">Wczytywanie profilu...</div>;
  if (error) return <div className="profile-status-msg error">{error}</div>;
  if (!profile) return null;

  const displayName = profile.first_name || profile.last_name 
    ? `${profile.first_name} ${profile.last_name}` 
    : profile.username;
    
  const locationInfo = [profile.city, profile.country].filter(Boolean).join(', ');
  const fallbackImage = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80';
  const avatarUrl = profile.avatar
    ? profile.avatar.startsWith('http')
      ? profile.avatar
      : `http://127.0.0.1:8000${profile.avatar.startsWith('/') ? '' : '/'}${profile.avatar}`
    : defaultAvatar;

  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMonday = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);

  const thisWeekStart = new Date(now.getFullYear(), now.getMonth(), diffToMonday, 0, 0, 0, 0);
  const thisWeekEnd = new Date(thisWeekStart);
  thisWeekEnd.setDate(thisWeekStart.getDate() + 6);
  thisWeekEnd.setHours(23, 59, 59, 999);

  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(thisWeekStart.getDate() - 7);
  const lastWeekEnd = new Date(thisWeekStart.getTime() - 1);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

  const formatRangeLabel = (start: Date, end: Date) => {
    const s = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
    const e = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
    return `${s} - ${e}`;
  };

  const formatCookedTimestamp = (isoDate: string) => {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return 'Recently';

    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(todayStart.getDate() - 1);

    const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    if (d >= todayStart) return `Today, ${timeStr}`;
    if (d >= yesterdayStart && d < todayStart) return `Yesterday, ${timeStr}`;
    if (d >= thisWeekStart) {
      const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
      return `${weekday}, ${timeStr}`;
    }
    const fullDate = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    return `${fullDate} • ${timeStr}`;
  };

  const cookedCountsMap = cookedHistory.reduce<Record<string, number>>((acc, item) => {
    const key = String(item.id || item.title);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const enrichHistoryItem = (item: CookedHistoryItem) => {
    const matched =
      favoriteRecipes.find((r) => r.id === item.id || r.title === item.title) ||
      myRecipes.find((r) => r.id === item.id || r.title === item.title) ||
      allRecipesCache.find((r) => r.id === item.id || r.title === item.title);

    return {
      ...item,
      image: item.image || matched?.get_image || matched?.image_url || fallbackImage,
      prep_time: item.prep_time || matched?.prep_time || 0,
      calories: item.calories || matched?.calories || 0,
      category: item.category || matched?.category || '',
      totalCount: cookedCountsMap[String(item.id || item.title)] || 1,
    };
  };

  const sortedHistory = [...cookedHistory].sort(
    (a, b) => new Date(b.cookedAt).getTime() - new Date(a.cookedAt).getTime()
  );

  const thisWeekItems = sortedHistory
    .filter((item) => {
      const d = new Date(item.cookedAt);
      return d >= thisWeekStart && d <= thisWeekEnd;
    })
    .map(enrichHistoryItem);

  const lastWeekItems = sortedHistory
    .filter((item) => {
      const d = new Date(item.cookedAt);
      return d >= lastWeekStart && d <= lastWeekEnd;
    })
    .map(enrichHistoryItem);

  const earlierThisMonthItems = sortedHistory
    .filter((item) => {
      const d = new Date(item.cookedAt);
      return d >= monthStart && d < lastWeekStart;
    })
    .map(enrichHistoryItem);

  const earlierMonthEnd = new Date(lastWeekStart.getTime() - 1);

  return (
    <div className="profile-page">
      <header className="profile-header">
        <div className="profile-main-info">
          <div className="avatar-container">
            <img
              src={avatarUrl}
              alt={displayName}
              className="profile-avatar"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = defaultAvatar;
              }}
            />
            <span className="verified-badge">
              <Check size={12} strokeWidth={3} />
            </span>
          </div>

          <div className="profile-details">
            <h1 className="profile-name">{displayName}</h1>
            
            {locationInfo && (
              <p className="profile-meta">
                <span className="location-tag">
                  <MapPin size={14} className="location-icon" /> {locationInfo}
                </span>
              </p>
            )}
            
            <p className="profile-bio">
              {profile.bio || 'Witaj na moim profilu! Szukam nowych smaków.'}
            </p>

            {isOwnProfile && (
              <div className="profile-actions">
                <button className="btn-edit-profile" onClick={handleEditClick}>
                  <Edit3 size={15} /> Edit Profile
                </button>
                <button
                  className="btn-icon-action"
                  onClick={handleShareProfile}
                  aria-label="Share profile"
                  title="Udostępnij profil"
                >
                  <Share2 size={16} />
                </button>

                {isStaffOrMod ? (
                  <button
                    className="btn-edit-profile btn-admin-panel"
                    onClick={() => navigate('/admin')}
                  >
                    <Shield size={15} /> Admin Panel
                  </button>
                ) : (
                  <button
                    className="btn-edit-profile btn-delete-account"
                    onClick={handleDeleteOwnAccount}
                  >
                    <Trash2 size={15} /> Delete Account
                  </button>
                )}
              </div>
            )}

            {!isOwnProfile && (
              <div className="profile-actions">
                <button
                  className="btn-icon-action"
                  onClick={handleShareProfile}
                  aria-label="Share profile"
                  title="Udostępnij profil"
                >
                  <Share2 size={16} />
                </button>

                <button
                  className="btn-edit-profile"
                  onClick={handleReportProfile}
                  title="Zgłoś profil"
                >
                  <Flag size={15} /> Zgłoś profil
                </button>

                {isStaffOrMod && (
                  <button
                    className="btn-edit-profile btn-ban-account"
                    onClick={handleBanProfileUser}
                  >
                    <Ban size={15} /> Zbanuj konto
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="profile-stats-grid">
          <div className="stat-card">
            <span className="stat-label">RECIPES</span>
            <div className="stat-value-row">
              <span className="stat-number">{profile.recipes_count}</span>
              <ChefHat size={22} className="stat-icon-green" />
            </div>
          </div>

          <div className="stat-card">
            <span className="stat-label">SAVED</span>
            <div className="stat-value-row">
              <span className="stat-number">{profile.saved_count || favoriteRecipes.length}</span>
              <Heart size={20} className="stat-icon-green" />
            </div>
          </div>

          <div className="stat-card">
            <span className="stat-label">COOKED</span>
            <div className="stat-value-row">
              <span className="stat-number">{cookedHistory.length}</span>
              <Flame size={20} className="stat-icon-green" />
            </div>
          </div>
        </div>
      </header>

      <nav className="profile-tabs-nav">
        {(isOwnProfile || profile.is_favorites_public) && (
          <button 
            className={`tab-btn ${activeTab === 'favorites' ? 'active' : ''}`}
            onClick={() => { setActiveTab('favorites'); setActiveCollectionId(null); setShowAllFavorites(false); }}
          >
            <Heart size={16} /> Favorites
          </button>
        )}
        {(isOwnProfile || profile.is_collections_public) && (
          <button 
            className={`tab-btn ${activeTab === 'collections' ? 'active' : ''}`}
            onClick={() => { setActiveTab('collections'); setShowAllFavorites(false); }}
          >
            <Bookmark size={16} /> Collections
          </button>
        )}
        {(isOwnProfile || profile.is_history_public) && (
          <button 
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => { setActiveTab('history'); setActiveCollectionId(null); setShowAllFavorites(false); }}
          >
            <History size={16} /> Cooked History
          </button>
        )}
        {(isOwnProfile || profile.is_my_recipes_public) && (
          <button 
            className={`tab-btn ${activeTab === 'myRecipes' ? 'active' : ''}`}
            onClick={() => { setActiveTab('myRecipes'); setActiveCollectionId(null); setShowAllFavorites(false); }}
          >
            <ChefHat size={16} /> My Recipes
          </button>
        )}
      </nav>

      {activeTab === 'favorites' && (isOwnProfile || profile.is_favorites_public) && (
        <section className="profile-section">
          <div className="section-header">
            <h2>Favorite Recipes</h2>
            {isOwnProfile && (
              <button 
                onClick={() => toggleSectionPrivacy('is_favorites_public')}
                className={`btn-privacy ${profile.is_favorites_public ? 'public' : 'private'}`}
              >
                {profile.is_favorites_public ? <Eye size={16} /> : <EyeOff size={16} />}
                {profile.is_favorites_public ? 'Public for others' : 'Hidden for others'}
              </button>
            )}
          </div>
          
          {loadingFavorites ? (
            <p className="profile-loading-text">Wczytywanie ulubionych...</p>
          ) : favoriteRecipes.length === 0 ? (
            <div className="profile-empty-state">
              <Heart size={48} className="profile-empty-icon" />
              <h3>Brak ulubionych</h3>
              <p>Nie ma jeszcze polubionych przepisów.</p>
            </div>
          ) : (
            <div className="recent-saves-grid favorites-grid-3">
              {displayedFavorites.map((recipe) => (
                <div key={recipe.id} className="save-recipe-card clickable" onClick={() => navigate(`/recipes/${recipe.id}`)}>
                  <div className="card-image-wrapper">
                    <img src={recipe.get_image || recipe.image_url || fallbackImage} alt={recipe.title} />
                    {isOwnProfile && (
                      <button className="heart-btn" onClick={(e) => handleRemoveFavorite(e, recipe.id)}>
                        <Heart size={16} className="heart-icon" />
                      </button>
                    )}
                    <div className="recipe-badges">
                      <span className="badge-translucent"><Clock size={12} /> {recipe.prep_time} MIN</span>
                    </div>
                  </div>
                  <div className="card-body">
                    <h3 className="recipe-card-title">{recipe.title}</h3>
                  </div>
                </div>
              ))}

              {hasMoreFavorites && (
                <div className="save-recipe-card profile-action-tile" onClick={() => setShowAllFavorites(true)}>
                  <Plus size={40} className="profile-action-tile-icon" />
                  <h3 className="profile-action-tile-title">Odkryj więcej</h3>
                  <p className="profile-action-tile-subtitle">
                    +{favoriteRecipes.length - 5} przepisów
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === 'collections' && (isOwnProfile || profile.is_collections_public) && (
        <section className="profile-section">
          {!activeCollectionId ? (
            <>
              <div className="section-header">
                <h2>Collections</h2>
                {isOwnProfile && (
                  <button 
                    onClick={() => toggleSectionPrivacy('is_collections_public')}
                    className={`btn-privacy ${profile.is_collections_public ? 'public' : 'private'}`}
                  >
                    {profile.is_collections_public ? <Eye size={16} /> : <EyeOff size={16} />}
                    {profile.is_collections_public ? 'Public for others' : 'Hidden for others'}
                  </button>
                )}
              </div>
              
              {collections.length === 0 && !isOwnProfile ? (
                <div className="profile-empty-state">
                  <Folder size={48} className="profile-empty-icon" />
                  <h3>Brak folderów</h3>
                  <p>Ten użytkownik nie utworzył jeszcze żadnej kolekcji.</p>
                </div>
              ) : (
                <div className="recent-saves-grid favorites-grid-3">
                  {isOwnProfile && (
                    <div className="save-recipe-card profile-action-tile transparent" onClick={() => setIsCreatingFolder(true)}>
                      <Plus size={40} className="profile-action-tile-icon" />
                      <h3 className="profile-action-tile-title">Nowy folder</h3>
                    </div>
                  )}
                  
                  {collections.map(col => (
                    <div key={col.id} className="save-recipe-card profile-folder-tile" onClick={() => setActiveCollectionId(col.id)}>
                      <Folder size={48} className="profile-folder-icon" />
                      <h3 className="profile-folder-title">{col.name}</h3>
                      <p className="profile-action-tile-subtitle">{col.recipes.length} przepisów</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="section-header collection-sub-header">
                <button className="btn-back-collection" onClick={() => setActiveCollectionId(null)}>
                  <ArrowLeft size={20} />
                </button>
                <h2>{activeCollectionObj?.name}</h2>
              </div>

              {activeCollectionObj?.recipes.length === 0 && !isOwnProfile ? (
                <div className="profile-empty-state">
                  <p>Ten folder jest jeszcze pusty.</p>
                </div>
              ) : (
                <div className="recent-saves-grid favorites-grid-3 collection-recipes-grid">
                  {isOwnProfile && (
                    <div className="save-recipe-card profile-action-tile transparent" onClick={() => setIsAddingRecipes(true)}>
                      <Plus size={40} className="profile-action-tile-icon" />
                      <h3 className="profile-action-tile-title">Dodaj z polubionych</h3>
                    </div>
                  )}
                  
                  {activeCollectionObj?.recipes.map(recipe => (
                    <div key={recipe.id} className="save-recipe-card clickable" onClick={() => navigate(`/recipes/${recipe.id}`)}>
                      <div className="card-image-wrapper">
                        <img src={recipe.get_image || recipe.image_url || fallbackImage} alt={recipe.title} />
                        <div className="recipe-badges">
                          <span className="badge-translucent"><Clock size={12} /> {recipe.prep_time} MIN</span>
                        </div>
                      </div>
                      <div className="card-body">
                        <h3 className="recipe-card-title">{recipe.title}</h3>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === 'history' && (isOwnProfile || profile.is_history_public) && (
        <section className="profile-section">
          <div className="section-header">
            <h2>Cooked History</h2>
            {isOwnProfile && (
              <button 
                onClick={() => toggleSectionPrivacy('is_history_public')}
                className={`btn-privacy ${profile.is_history_public ? 'public' : 'private'}`}
              >
                {profile.is_history_public ? <Eye size={16} /> : <EyeOff size={16} />}
                {profile.is_history_public ? 'Public for others' : 'Hidden for others'}
              </button>
            )}
          </div>

          {cookedHistory.length === 0 ? (
            <div className="profile-empty-state">
              <History size={48} className="profile-empty-icon" />
              <h3>No Cooking History Yet</h3>
              <p>Ukończ przepis w trybie gotowania, aby zapisać go w historii.</p>
            </div>
          ) : (
            <>
              {thisWeekItems.length > 0 && (
                <div className="history-group">
                  <div className="history-group-header">
                    <div className="history-group-title">
                      <span className="history-group-dot" />
                      <h3>This Week</h3>
                      <span className="history-group-count">
                        {thisWeekItems.length} {thisWeekItems.length === 1 ? 'meal' : 'meals'} cooked
                      </span>
                    </div>
                    <span className="history-date-range">{formatRangeLabel(thisWeekStart, thisWeekEnd)}</span>
                  </div>

                  <div className="history-cards-grid">
                    {thisWeekItems.map((item, idx) => (
                      <div key={`${item.id}-${item.cookedAt}-${idx}`} className="history-card">
                        <div className="history-card-image" onClick={() => navigate(`/recipes/${item.id}`)}>
                          <img src={item.image} alt={item.title} />
                          <span className="history-timestamp-pill">
                            <History size={12} /> {formatCookedTimestamp(item.cookedAt)}
                          </span>
                          <div className="history-badges-row">
                            {item.prep_time ? <span className="history-pill-green">{item.prep_time} min</span> : null}
                            {item.calories ? <span className="history-pill-dark">{item.calories} kcal</span> : null}
                            {item.category ? <span className="history-pill-dark">{item.category}</span> : null}
                          </div>
                        </div>

                        <div className="history-card-content">
                          <h4 className="history-card-title" onClick={() => navigate(`/recipes/${item.id}`)}>
                            {item.title}
                          </h4>

                          <div className="history-card-footer">
                            <span className="history-cooked-total">
                              Cooked {item.totalCount} {item.totalCount === 1 ? 'time' : 'times'} total
                            </span>
                            <button
                              className="btn-cook-again"
                              onClick={() => navigate(`/recipes/${item.id}`)}
                            >
                              <RotateCcw size={13} /> Cook Again
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lastWeekItems.length > 0 && (
                <div className="history-group">
                  <div className="history-group-header">
                    <div className="history-group-title">
                      <span className="history-group-dot" />
                      <h3>Last Week</h3>
                      <span className="history-group-count">
                        {lastWeekItems.length} {lastWeekItems.length === 1 ? 'meal' : 'meals'} cooked
                      </span>
                    </div>
                    <span className="history-date-range">{formatRangeLabel(lastWeekStart, lastWeekEnd)}</span>
                  </div>

                  <div className="history-cards-grid">
                    {lastWeekItems.map((item, idx) => (
                      <div key={`${item.id}-${item.cookedAt}-${idx}`} className="history-card">
                        <div className="history-card-image" onClick={() => navigate(`/recipes/${item.id}`)}>
                          <img src={item.image} alt={item.title} />
                          <span className="history-timestamp-pill">
                            <History size={12} /> {formatCookedTimestamp(item.cookedAt)}
                          </span>
                          <div className="history-badges-row">
                            {item.prep_time ? <span className="history-pill-green">{item.prep_time} min</span> : null}
                            {item.calories ? <span className="history-pill-dark">{item.calories} kcal</span> : null}
                            {item.category ? <span className="history-pill-dark">{item.category}</span> : null}
                          </div>
                        </div>

                        <div className="history-card-content">
                          <h4 className="history-card-title" onClick={() => navigate(`/recipes/${item.id}`)}>
                            {item.title}
                          </h4>

                          <div className="history-card-footer">
                            <span className="history-cooked-total">
                              Cooked {item.totalCount} {item.totalCount === 1 ? 'time' : 'times'} total
                            </span>
                            <button
                              className="btn-cook-again"
                              onClick={() => navigate(`/recipes/${item.id}`)}
                            >
                              <RotateCcw size={13} /> Cook Again
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {earlierThisMonthItems.length > 0 && (
                <div className="history-group">
                  <div className="history-group-header">
                    <div className="history-group-title">
                      <span className="history-group-dot muted" />
                      <h3>Earlier this Month</h3>
                      <span className="history-group-count">
                        {earlierThisMonthItems.length} {earlierThisMonthItems.length === 1 ? 'meal' : 'meals'} cooked
                      </span>
                    </div>
                    {earlierMonthEnd >= monthStart && (
                      <span className="history-date-range">{formatRangeLabel(monthStart, earlierMonthEnd)}</span>
                    )}
                  </div>

                  <div className="history-month-list">
                    {earlierThisMonthItems.map((item, idx) => {
                      const cookedDay = new Date(item.cookedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      });
                      return (
                        <div key={`${item.id}-${item.cookedAt}-${idx}`} className="history-month-row">
                          <div className="history-month-left" onClick={() => navigate(`/recipes/${item.id}`)}>
                            <img src={item.image} alt={item.title} className="history-month-thumb" />
                            <div>
                              <div className="history-month-title-row">
                                <h4>{item.title}</h4>
                                {item.category && <span className="history-pill-green">{item.category}</span>}
                              </div>
                              <p className="history-month-meta">
                                Cooked on {cookedDay}
                                {item.prep_time ? ` • ${item.prep_time} mins` : ''}
                                {item.calories ? ` • ${item.calories} kcal` : ''}
                              </p>
                            </div>
                          </div>

                          <button
                            className="btn-cook-again-outline"
                            onClick={() => navigate(`/recipes/${item.id}`)}
                          >
                            <RotateCcw size={13} /> Cook Again
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === 'myRecipes' && (isOwnProfile || profile.is_my_recipes_public) && (
        <section className="profile-section">
          <div className="section-header">
            <h2>{isOwnProfile ? 'My Recipes' : `Recipes by ${profile.username}`}</h2>
            {isOwnProfile && (
              <button 
                onClick={() => toggleSectionPrivacy('is_my_recipes_public')}
                className={`btn-privacy ${profile.is_my_recipes_public ? 'public' : 'private'}`}
              >
                {profile.is_my_recipes_public ? <Eye size={16} /> : <EyeOff size={16} />}
                {profile.is_my_recipes_public ? 'Public for others' : 'Hidden for others'}
              </button>
            )}
          </div>
          
          {myRecipes.length === 0 ? (
            <div className="profile-empty-compact">
              <p>Brak stworzonych przepisów.</p>
            </div>
          ) : (
            <div className="recent-saves-grid favorites-grid-3">
              {myRecipes.map((recipe) => (
                <div key={recipe.id} className="save-recipe-card clickable" onClick={() => navigate(`/recipes/${recipe.id}`)}>
                  <div className="card-image-wrapper">
                    <img src={recipe.get_image || recipe.image_url || fallbackImage} alt={recipe.title} />
                  </div>
                  <div className="card-body">
                    <h3 className="recipe-card-title">{recipe.title}</h3>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {isEditing && isOwnProfile && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>Edit Profile</h2>
            <form onSubmit={handleEditSubmit} className="edit-profile-form">
              <div className="form-group-row">
                <div className="form-group">
                  <label>First Name</label>
                  <input type="text" name="first_name" value={editForm.first_name} onChange={handleEditChange} />
                </div>
                <div className="form-group">
                  <label>Last Name</label>
                  <input type="text" name="last_name" value={editForm.last_name} onChange={handleEditChange} />
                </div>
              </div>
              
              <div className="form-group-row">
                <div className="form-group">
                  <label>City</label>
                  <input type="text" name="city" value={editForm.city} onChange={handleEditChange} placeholder="e.g. Milan" />
                </div>
                <div className="form-group">
                  <label>Country</label>
                  <input type="text" name="country" value={editForm.country} onChange={handleEditChange} placeholder="e.g. Italy" />
                </div>
              </div>

              <div className="form-group">
                <label>Bio</label>
                <textarea name="bio" value={editForm.bio} onChange={handleEditChange} rows={3} placeholder="Tell us about your culinary journey..." />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setIsEditing(false)}>Cancel</button>
                <button type="submit" className="btn-save">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCreatingFolder && isOwnProfile && (
        <div className="modal-overlay">
          <div className="modal-content modal-content-sm">
            <h2>Nowy folder kolekcji</h2>
            <form onSubmit={handleCreateFolder} className="edit-profile-form">
              <div className="form-group">
                <label>Nazwa folderu</label>
                <input 
                  type="text" 
                  value={newFolderName} 
                  onChange={(e) => setNewFolderName(e.target.value)} 
                  placeholder="np. Słodkie wypieki" 
                  autoFocus 
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => { setIsCreatingFolder(false); setNewFolderName(''); }}>Anuluj</button>
                <button type="submit" className="btn-save">Stwórz</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAddingRecipes && isOwnProfile && (
        <div className="modal-overlay">
          <div className="modal-content modal-content-lg">
            <h2>Wybierz przepisy do dodania</h2>
            <p className="modal-subtitle">Kliknij przepisy ze swoich ulubionych, aby dodać je do tego folderu.</p>
            
            {favoriteRecipes.length === 0 ? (
              <p className="modal-empty-text">Nie masz jeszcze żadnych ulubionych przepisów.</p>
            ) : (
              <div className="recent-saves-grid modal-recipes-scroll">
                {favoriteRecipes.map(recipe => {
                  const isSelected = recipe.id !== undefined && selectedRecipeIds.includes(recipe.id);
                  return (
                    <div 
                      key={recipe.id} 
                      className={`save-recipe-card modal-selectable-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => toggleRecipeSelection(recipe.id)}
                    >
                      <div className="card-image-wrapper">
                        <img src={recipe.get_image || recipe.image_url || fallbackImage} alt={recipe.title} />
                        {isSelected && (
                          <div className="modal-selected-badge">
                            <Check size={16} />
                          </div>
                        )}
                      </div>
                      <div className="card-body">
                        <h3 className="recipe-card-title">{recipe.title}</h3>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            
            <div className="modal-actions modal-actions-spaced">
              <button type="button" className="btn-cancel" onClick={() => { setIsAddingRecipes(false); setSelectedRecipeIds([]); }}>Anuluj</button>
              <button type="button" className="btn-save" onClick={handleSaveRecipesToFolder}>Zapisz w folderze</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserProfile;