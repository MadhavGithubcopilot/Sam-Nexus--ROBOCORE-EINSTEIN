import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

describe('Firestore Security Rules & Blueprint Alignment', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'),
  ) as {
    entities: Record<string, { required?: string[]; properties: Record<string, unknown> }>;
    firestore: Record<string, unknown>;
  };

  it('declares rules_version 2 and a default-deny catch-all at the top', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
  });

  it('enforces verified email, valid IDs, and owner isolation across every collection', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
    expect(rules).toContain('existing().ownerId == request.auth.uid');
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
  });

  it('has a dedicated match block and validation helper for every blueprint entity', () => {
    const expectedHelpers = [
      'isValidUserSettings',
      'isValidMemoryItem',
      'isValidSpecialistAgent',
      'isValidConversation',
      'isValidChatMessage',
      'isValidOrchestrationRun',
      'isValidGeneratedAppProject',
      'isValidGeneratedAppFile',
    ];
    for (const helper of expectedHelpers) {
      expect(rules).toContain(`function ${helper}(data)`);
    }

    const expectedPaths = [
      'match /users/{userId}',
      'match /memories/{memoryId}',
      'match /agents/{agentId}',
      'match /conversations/{conversationId}',
      'match /messages/{messageId}',
      'match /orchestrations/{orchestrationId}',
      'match /projects/{projectId}',
      'match /files/{fileId}',
    ];
    for (const p of expectedPaths) {
      expect(rules).toContain(p);
    }

    expect(Object.keys(blueprint.firestore).length).toBe(8);
  });

  it('enforces terminal state locking on orchestration runs and immutable messages', () => {
    expect(rules).toContain("existing().status == 'running'");
    expect(rules).toContain('allow update: if false;');
  });
});
