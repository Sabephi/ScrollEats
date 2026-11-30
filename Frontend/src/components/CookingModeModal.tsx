import React, { useState, useEffect, useRef } from 'react';
import { X, Clock, Play, Pause, ArrowLeft, ArrowRight, Check, RotateCcw } from 'lucide-react';
import './CookingModeModal.css';

export interface CookingStep {
  title: string;
  description: string;
}

export interface CookingIngredient {
  id?: string | number;
  name: string;
  amount: string | number;
  unit?: string;
}

interface CookingModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipeId?: number;
  recipeTitle: string;
  recipeImage?: string;
  prepTime?: number;
  calories?: number;
  category?: string;
  steps: CookingStep[];
  ingredients: CookingIngredient[];
}

export const CookingModeModal: React.FC<CookingModeModalProps> = ({
  isOpen,
  onClose,
  recipeId,
  recipeTitle,
  recipeImage,
  prepTime,
  calories,
  category,
  steps,
  ingredients
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number | string>>(new Set());

  const [timeLeft, setTimeLeft] = useState(300);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [isEditingTime, setIsEditingTime] = useState(false);
  const [editTimeValue, setEditTimeValue] = useState('');

  const hasCountedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      hasCountedRef.current = false;
      setCurrentStepIndex(0);
      setIsTimerRunning(false);
      return;
    }

    if (steps.length > 0 && currentStepIndex === steps.length - 1 && !hasCountedRef.current) {
      hasCountedRef.current = true;

      const token = localStorage.getItem('access_token');
      const username = localStorage.getItem('username');

      if (token && username) {
        const storageKey = `cooked_history_${username}`;
        try {
          const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
          const updated = [
            {
              id: recipeId ?? Date.now(),
              title: recipeTitle,
              image: recipeImage || '',
              prep_time: prepTime || 0,
              calories: calories || 0,
              category: category || '',
              cookedAt: new Date().toISOString(),
            },
            ...(Array.isArray(existing) ? existing : []),
          ];
          localStorage.setItem(storageKey, JSON.stringify(updated));
        } catch (e) {
          console.error('Błąd zapisu historii gotowania:', e);
        }
      }
    }
  }, [isOpen, currentStepIndex, steps.length, recipeId, recipeTitle, recipeImage, prepTime, calories, category]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft <= 0) {
      setIsTimerRunning(false);
      setTimeLeft(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timeLeft]);

  if (!isOpen || steps.length === 0) return null;

  const currentStep = steps[currentStepIndex];
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === steps.length - 1;

  const toggleIngredient = (id: number | string) => {
    const newChecked = new Set(checkedIngredients);
    if (newChecked.has(id)) {
      newChecked.delete(id);
    } else {
      newChecked.add(id);
    }
    setCheckedIngredients(newChecked);
  };

  const handleNext = () => {
    if (!isLastStep) setCurrentStepIndex((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (!isFirstStep) setCurrentStepIndex((prev) => prev - 1);
  };

  const resetTimer = () => {
    setIsTimerRunning(false);
    setTimeLeft(0);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleTimeSubmit = () => {
    let newSeconds = 0;
    const value = editTimeValue.trim();

    if (value.includes(':')) {
      const [m, s] = value.split(':');
      newSeconds = (parseInt(m) || 0) * 60 + (parseInt(s) || 0);
    } else {
      newSeconds = (parseInt(value) || 0) * 60;
    }

    setTimeLeft(newSeconds);
    setIsEditingTime(false);
  };

  return (
    <div className="cooking-modal-overlay">
      <div className="cooking-modal-content">
        <button className="cooking-close-btn" onClick={onClose}>
          <X size={20} />
        </button>

        <div className="cooking-progress-container">
          <div className="cooking-steps-labels">
            {steps.map((step, idx) => {
              const isActive = idx === currentStepIndex;
              const isCompleted = idx < currentStepIndex;
              return (
                <span
                  key={idx}
                  className={`step-label ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                >
                  {`${(idx + 1).toString().padStart(2, '0')} ${step.title.substring(0, 20)}`}
                </span>
              );
            })}
          </div>
          <div className="cooking-progress-bar">
            {steps.map((_, idx) => (
              <div
                key={idx}
                className={`progress-segment ${idx === currentStepIndex ? 'active' : ''} ${idx < currentStepIndex ? 'completed' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className="cooking-main-body">
          <div className="cooking-instructions">
            <h2>{currentStep.title}</h2>
            <p>{currentStep.description}</p>
          </div>

          <div className="cooking-ingredients-box">
            <div className="ingredients-header">
              <h3>Potrzebne składniki</h3>
              <span className="ingredients-count">{ingredients.length} items</span>
            </div>

            <div className="ingredients-list">
              {ingredients.map((ing, idx) => {
                const itemId = ing.id ?? idx;
                const isChecked = checkedIngredients.has(itemId);
                return (
                  <div key={itemId} className="ingredient-item" onClick={() => toggleIngredient(itemId)}>
                    <div className={`ingredient-checkbox ${isChecked ? 'checked' : ''}`}>
                      {isChecked && <Check size={12} color="white" />}
                    </div>
                    <span className={`ingredient-name ${isChecked ? 'checked' : ''}`}>
                      {ing.name}
                    </span>
                    <span className="ingredient-amount">{ing.amount}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="cooking-footer">
          <button className="btn-nav btn-prev" onClick={handlePrev} disabled={isFirstStep}>
            <ArrowLeft size={18} /> Poprzedni krok
          </button>

          <div className="cooking-timer">
            <div className="timer-display">
              <Clock size={16} /> TIMER
              {isEditingTime ? (
                <input
                  type="text"
                  autoFocus
                  className="timer-input"
                  value={editTimeValue}
                  onChange={(e) => setEditTimeValue(e.target.value)}
                  onBlur={handleTimeSubmit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleTimeSubmit();
                  }}
                  placeholder="00:00"
                />
              ) : (
                <span
                  className="timer-clickable-text"
                  onClick={() => {
                    if (!isTimerRunning) {
                      setEditTimeValue(formatTime(timeLeft));
                      setIsEditingTime(true);
                    }
                  }}
                  title={!isTimerRunning ? 'Kliknij, aby wpisać własny czas' : ''}
                >
                  {formatTime(timeLeft)}
                </span>
              )}
            </div>
            <button
              className="btn-timer-action"
              onClick={() => setIsTimerRunning(!isTimerRunning)}
            >
              {isTimerRunning ? <Pause size={14} /> : <Play size={14} fill="#000" />}
              {isTimerRunning ? 'Pause' : 'Start'}
            </button>
            <button className="btn-timer-reset" onClick={resetTimer} title="Wyzeruj stoper">
              <RotateCcw size={14} /> Reset
            </button>
          </div>

          <button
            className="btn-nav btn-next"
            onClick={isLastStep ? onClose : handleNext}
          >
            {isLastStep ? 'Zakończ gotowanie' : 'Następny krok'}
            {!isLastStep && <ArrowRight size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
};