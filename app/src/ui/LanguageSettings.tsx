import { feel } from '../feel';
import { setLanguage, t, type Lang } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

const CHOICES: { lang: Lang; nameKey: 'ui.lang.russian' | 'ui.lang.english' }[] = [
  { lang: 'ru', nameKey: 'ui.lang.russian' },
  { lang: 'en', nameKey: 'ui.lang.english' },
];

function choose(next: Lang, current: Lang): void {
  if (next === current) return;
  feel.select();
  setLanguage(next);
}

/** Desktop Settings: the same On/Off segment as Map animations, with Русский and English. */
export function LanguageSettings() {
  const lang = useLanguage();
  return (
    <div className="settings-row" onKeyDown={(e) => e.stopPropagation()}>
      <span id="language-label" className="lbl">{t('ui.lang.label')}</span>
      <div className="seg small" role="group" aria-labelledby="language-label" data-testid="settings-language">
        {CHOICES.map(({ lang: value, nameKey }) => (
          <button
            key={value}
            type="button"
            className={lang === value ? 'on' : ''}
            aria-pressed={lang === value}
            onClick={() => choose(value, lang)}
          >
            {t(nameKey)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Phone Settings: the kit segment, same choice and the same saved preference. */
export function LanguageSettingsPhone() {
  const lang = useLanguage();
  return (
    <div className="m-seg" role="group" aria-label={t('ui.lang.label')} data-testid="settings-language">
      {CHOICES.map(({ lang: value, nameKey }) => (
        <button
          key={value}
          type="button"
          className={lang === value ? 'on' : ''}
          aria-pressed={lang === value}
          onClick={() => choose(value, lang)}
        >
          {t(nameKey)}
        </button>
      ))}
    </div>
  );
}
