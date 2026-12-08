import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  GeneratedFile,
  MemoryCategory,
  ResponseStyle,
  VoiceName,
} from '../shared/schemas';

export interface UserSettingsDoc {
  ownerId: string;
  displayName: string;
  voiceName: VoiceName;
  autoSpeak: boolean;
  memoryEnabled: boolean;
  responseStyle: ResponseStyle;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemoryItemDoc {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  content: string;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SpecialistAgentDoc {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  domain: string;
  systemPrompt: string;
  voiceName: VoiceName;
  capabilities: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ConversationDoc {
  id: string;
  ownerId: string;
  title: string;
  agentId: string;
  agentName: string;
  lastMessagePreview: string;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessageDoc {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  agentName: string;
  attachmentNames: string[];
  createdAtMs: number;
}

export interface OrchestrationRunDoc {
  id: string;
  ownerId: string;
  goal: string;
  agentNames: string[];
  finalSynthesis: string;
  status: 'running' | 'completed' | 'failed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneratedAppProjectDoc {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  stack: string;
  architectureNotes: string;
  fileCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneratedAppFileDoc {
  id: string;
  ownerId: string;
  path: string;
  language: string;
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function ensureUserSettings(
  uid: string,
  displayName: string,
): Promise<UserSettingsDoc> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserSettingsDoc;
    }
    const initial: Omit<UserSettingsDoc, 'createdAt' | 'updatedAt'> & {
      createdAt: ReturnType<typeof serverTimestamp>;
      updatedAt: ReturnType<typeof serverTimestamp>;
    } = {
      ownerId: uid,
      displayName: (displayName || 'Nexus User').slice(0, 100),
      voiceName: 'Zephyr',
      autoSpeak: true,
      memoryEnabled: true,
      responseStyle: 'balanced',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initial);
    return {
      ownerId: uid,
      displayName: initial.displayName,
      voiceName: initial.voiceName,
      autoSpeak: initial.autoSpeak,
      memoryEnabled: initial.memoryEnabled,
      responseStyle: initial.responseStyle,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<Pick<UserSettingsDoc, 'displayName' | 'voiceName' | 'autoSpeak' | 'memoryEnabled' | 'responseStyle'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const current = snap.data() as UserSettingsDoc;
    await updateDoc(ref, {
      ownerId: uid,
      displayName: (patch.displayName ?? current.displayName).slice(0, 100),
      voiceName: patch.voiceName ?? current.voiceName,
      autoSpeak: patch.autoSpeak ?? current.autoSpeak,
      memoryEnabled: patch.memoryEnabled ?? current.memoryEnabled,
      responseStyle: patch.responseStyle ?? current.responseStyle,
      createdAt: current.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeMemories(
  uid: string,
  onData: (items: MemoryItemDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/memories`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: MemoryItemDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            category: data.category as MemoryCategory,
            content: String(data.content),
            active: Boolean(data.active),
            createdAtMs: toMs(data.createdAt),
            updatedAtMs: toMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export async function createMemory(
  uid: string,
  input: { category: MemoryCategory; content: string },
): Promise<string> {
  const path = `users/${uid}/memories`;
  const newRef = doc(collection(db, path));
  try {
    await setDoc(newRef, {
      ownerId: uid,
      category: input.category,
      content: input.content.trim().slice(0, 1000),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${newRef.id}`);
  }
}

export async function updateMemory(
  uid: string,
  memoryId: string,
  patch: Partial<Pick<MemoryItemDoc, 'category' | 'content' | 'active'>>,
): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    const ref = doc(db, 'users', uid, 'memories', memoryId);
    const snap = await getDoc(ref);
    const current = snap.data()!;
    await updateDoc(ref, {
      ownerId: uid,
      category: patch.category ?? current.category,
      content: (patch.content ?? current.content).trim().slice(0, 1000),
      active: patch.active ?? current.active,
      createdAt: current.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeAgents(
  uid: string,
  onData: (items: SpecialistAgentDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/agents`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: SpecialistAgentDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            name: String(data.name),
            role: String(data.role),
            domain: String(data.domain),
            systemPrompt: String(data.systemPrompt),
            voiceName: data.voiceName as VoiceName,
            capabilities: Array.isArray(data.capabilities) ? data.capabilities.map(String) : [],
            createdAtMs: toMs(data.createdAt),
            updatedAtMs: toMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export async function createSpecialistAgent(
  uid: string,
  agent: {
    name: string;
    role: string;
    domain: string;
    systemPrompt: string;
    voiceName: VoiceName;
    capabilities: string[];
  },
): Promise<string> {
  const path = `users/${uid}/agents`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      name: agent.name.trim().slice(0, 80),
      role: agent.role.trim().slice(0, 120),
      domain: agent.domain.trim().slice(0, 80),
      systemPrompt: agent.systemPrompt.trim().slice(0, 6000),
      voiceName: agent.voiceName,
      capabilities: agent.capabilities.slice(0, 10).map((c) => c.trim().slice(0, 120)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteSpecialistAgent(uid: string, agentId: string): Promise<void> {
  const path = `users/${uid}/agents/${agentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'agents', agentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeConversations(
  uid: string,
  onData: (items: ConversationDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/conversations`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ConversationDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            title: String(data.title),
            agentId: String(data.agentId),
            agentName: String(data.agentName),
            lastMessagePreview: String(data.lastMessagePreview ?? ''),
            messageCount: Number(data.messageCount ?? 0),
            createdAtMs: toMs(data.createdAt),
            updatedAtMs: toMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export function subscribeMessages(
  uid: string,
  conversationId: string,
  onData: (items: ChatMessageDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessageDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            role: data.role as 'user' | 'assistant',
            content: String(data.content),
            agentName: String(data.agentName),
            attachmentNames: Array.isArray(data.attachmentNames)
              ? data.attachmentNames.map(String)
              : [],
            createdAtMs: toMs(data.createdAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export async function createConversation(
  uid: string,
  input: { title: string; agentId: string; agentName: string },
): Promise<string> {
  const path = `users/${uid}/conversations`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: input.title.trim().slice(0, 160) || 'New Session',
      agentId: input.agentId.slice(0, 128),
      agentName: input.agentName.slice(0, 80),
      lastMessagePreview: '',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function appendChatTurn(
  uid: string,
  conversationId: string,
  turn: {
    role: 'user' | 'assistant';
    content: string;
    agentName: string;
    attachmentNames?: string[];
    titleIfFirst?: string;
  },
): Promise<void> {
  const convRef = doc(db, 'users', uid, 'conversations', conversationId);
  const msgRef = doc(collection(db, 'users', uid, 'conversations', conversationId, 'messages'));
  try {
    const convSnap = await getDoc(convRef);
    const convData = convSnap.data();
    if (!convData) throw new Error('Conversation not found');

    const batch = writeBatch(db);
    batch.set(msgRef, {
      ownerId: uid,
      role: turn.role,
      content: turn.content.slice(0, 32_000),
      agentName: turn.agentName.slice(0, 80),
      attachmentNames: (turn.attachmentNames ?? []).slice(0, 5).map((s) => s.slice(0, 120)),
      createdAt: serverTimestamp(),
    });
    batch.update(convRef, {
      ownerId: uid,
      title:
        turn.titleIfFirst && Number(convData.messageCount) === 0
          ? turn.titleIfFirst.slice(0, 160)
          : convData.title,
      agentId: convData.agentId,
      agentName: convData.agentName,
      lastMessagePreview: turn.content.replace(/\s+/g, ' ').trim().slice(0, 240),
      messageCount: Number(convData.messageCount ?? 0) + 1,
      createdAt: convData.createdAt,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/conversations/${conversationId}`);
  }
}

export async function deleteConversation(uid: string, conversationId: string): Promise<void> {
  const convPath = `users/${uid}/conversations/${conversationId}`;
  try {
    const msgSnap = await getDocs(
      query(collection(db, `${convPath}/messages`), where('ownerId', '==', uid), limit(200)),
    );
    const batch = writeBatch(db);
    msgSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'conversations', conversationId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export function subscribeOrchestrations(
  uid: string,
  onData: (items: OrchestrationRunDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/orchestrations`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: OrchestrationRunDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            goal: String(data.goal),
            agentNames: Array.isArray(data.agentNames) ? data.agentNames.map(String) : [],
            finalSynthesis: String(data.finalSynthesis),
            status: data.status as 'running' | 'completed' | 'failed',
            createdAtMs: toMs(data.createdAt),
            updatedAtMs: toMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export async function saveOrchestrationRun(
  uid: string,
  run: { goal: string; agentNames: string[]; finalSynthesis: string; status: 'completed' | 'failed' },
): Promise<string> {
  const path = `users/${uid}/orchestrations`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      goal: run.goal.trim().slice(0, 1000),
      agentNames: run.agentNames.slice(0, 6).map((s) => s.slice(0, 120)),
      finalSynthesis: run.finalSynthesis.slice(0, 32_000),
      status: run.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export function subscribeProjects(
  uid: string,
  onData: (items: GeneratedAppProjectDoc[]) => void,
  onErr?: (err: Error) => void,
): () => void {
  const path = `users/${uid}/projects`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list: GeneratedAppProjectDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            title: String(data.title),
            description: String(data.description),
            stack: String(data.stack),
            architectureNotes: String(data.architectureNotes),
            fileCount: Number(data.fileCount ?? 0),
            createdAtMs: toMs(data.createdAt),
            updatedAtMs: toMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onErr?.(e as Error);
      }
    },
  );
}

export async function saveGeneratedProject(
  uid: string,
  project: {
    title: string;
    description: string;
    stack: string;
    architectureNotes: string;
    files: GeneratedFile[];
  },
): Promise<string> {
  const projPath = `users/${uid}/projects`;
  const projRef = doc(collection(db, projPath));
  try {
    const batch = writeBatch(db);
    batch.set(projRef, {
      ownerId: uid,
      title: project.title.slice(0, 120),
      description: project.description.slice(0, 2000),
      stack: project.stack.slice(0, 120),
      architectureNotes: project.architectureNotes.slice(0, 8000),
      fileCount: Math.min(project.files.length, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const f of project.files.slice(0, 20)) {
      const fileRef = doc(collection(db, projPath, projRef.id, 'files'));
      batch.set(fileRef, {
        ownerId: uid,
        path: f.path.slice(0, 240),
        language: f.language.slice(0, 40),
        content: f.content.slice(0, 64_000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return projRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${projPath}/${projRef.id}`);
  }
}

export async function loadProjectFiles(
  uid: string,
  projectId: string,
): Promise<GeneratedAppFileDoc[]> {
  const path = `users/${uid}/projects/${projectId}/files`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          path: String(data.path),
          language: String(data.language),
          content: String(data.content),
          createdAtMs: toMs(data.createdAt),
          updatedAtMs: toMs(data.updatedAt),
        };
      })
      .sort((a, b) => a.path.localeCompare(b.path));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateProjectFileContent(
  uid: string,
  projectId: string,
  fileId: string,
  updatedContent: string,
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/files/${fileId}`;
  try {
    const ref = doc(db, 'users', uid, 'projects', projectId, 'files', fileId);
    const snap = await getDoc(ref);
    const current = snap.data()!;
    await updateDoc(ref, {
      ownerId: uid,
      path: current.path,
      language: current.language,
      content: updatedContent.slice(0, 64_000),
      createdAt: current.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProject(uid: string, projectId: string): Promise<void> {
  const projPath = `users/${uid}/projects/${projectId}`;
  try {
    const filesSnap = await getDocs(
      query(collection(db, `${projPath}/files`), where('ownerId', '==', uid), limit(50)),
    );
    const batch = writeBatch(db);
    filesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'projects', projectId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, projPath);
  }
}
