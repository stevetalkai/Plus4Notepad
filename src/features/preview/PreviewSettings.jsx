import { useState } from 'react';
import { t } from '../../i18n/zh-Hans.js';
import { editableKinds, readPreviewPreference, writePreviewPreference } from './automaticPreview.js';
import './previewSettings.css';

export function PreviewSettings() {
  const [values, setValues] = useState(() => Object.fromEntries(['enabled', ...editableKinds].map(key => [key, readPreviewPreference(key)])));
  function toggle(key) {
    return <input type="checkbox" checked={values[key]} onChange={event => {
      const value = event.target.checked;
      setValues(previous => ({ ...previous, [key]: value }));
      writePreviewPreference(key, value);
    }} />;
  }
  return <section className="preview-settings">
    <h3>{t('app.preview')}</h3>
    <label>{toggle('enabled')}{t('app.preview_settings.open_automatically')}</label>
    <fieldset disabled={!values.enabled}>
      {editableKinds.map(kind => <label key={kind}>{toggle(kind)}{t(`app.preview_settings.type_${kind}`)}</label>)}
    </fieldset>
  </section>;
}
