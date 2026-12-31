import { useDocuments } from './features/documents/useDocuments.js';
import { DocumentWorkspace } from './features/layout/DocumentWorkspace.jsx';

export default function App() {
  const documents = useDocuments();
  return <DocumentWorkspace {...documents} />;
}
