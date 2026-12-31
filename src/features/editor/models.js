import { registerStreamedBlockStore } from './streamed/blockRegistry.js';
import { csvModelInput } from '../csv/modelInput.js';
import { monaco } from './runtime.js';
import { attachBufferFormatting } from './bufferFormatting.js';
import { languageForName, monacoLanguageId } from './languageCatalog.js';
import { isLargeModel } from './performance.js';
import { configureJSONCSupport, isJSONCFileName } from './jsonLanguageModels.js';

export { languageForName };

export function syncModelLanguage(model, name) {
  if (!model || model.isDisposed()) return;
  model.performanceLarge = isLargeModel(model);
  model.requestedLanguage = model.preferredLanguage ?? languageForName(name);
  const target = monacoLanguageId(model.requestedLanguage);
  const available = monaco.languages.getLanguages().some(({ id }) => id === target);
  const effective = !model.performanceLarge && available ? target : 'plaintext';
  model.jsoncDocument = effective === 'json' && isJSONCFileName(name);
  if (model.getLanguageId() !== effective) monaco.editor.setModelLanguage(model, effective);
  configureJSONCSupport(monaco);
}

export function createBuffer(file) {
  let model;
  const store = file.factory?.blockStore;
  try {
    model = monaco.editor.createModel(
      file.factory ?? csvModelInput(file.text, file.name), 'plaintext', file.factory ? undefined : monaco.Uri.parse(`inmemory://documents/${file.id}`),
    );
    attachBufferFormatting(model, file);
    registerStreamedBlockStore(model, store);
    model.streamed = file.draft ? !!file.streamed : file.streamBytes != null;
    syncModelLanguage(model, file.name);
    return model;
  } catch (error) {
    model?.dispose();
    store?.dispose();
    throw error;
  }
}
