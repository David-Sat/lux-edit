import { MutationRecord, SourceLocation, VisualEditBatch, VoiceTargetPin } from './types.js';
import { mapStyleToTailwind } from './tailwind-mapper.js';
import { normalizeRoute } from './route.js';
import { computeBatchRevisionHash, computeTargetHash } from './hash.js';

let mutationCounter = 0;
function genMutationId(): string {
  return `mut_${Date.now().toString(36)}_${(++mutationCounter).toString(36)}`;
}

export function computeTextDiff(
  originalText: string,
  currentText: string,
  targetSelector: string,
  sourceLocation?: SourceLocation,
  htmlSnippet?: string
): MutationRecord | null {
  const before = originalText.trim();
  const after = currentText.trim();
  if (before === after) return null;

  return {
    id: genMutationId(),
    type: 'TEXT_EDIT',
    targetSelector,
    sourceLocation,
    htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
    before,
    after,
    targetHash: computeTargetHash({
      selector: targetSelector,
      sourceLocation,
      text: after,
      htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
    }),
    details: {
      charDelta: after.length - before.length,
    },
  };
}

export function computeStyleDiff(
  originalStyles: Record<string, string>,
  currentStyles: Record<string, string>,
  targetSelector: string,
  sourceLocation?: SourceLocation,
  htmlSnippet?: string
): MutationRecord[] {
  const mutations: MutationRecord[] = [];
  const allProps = new Set([...Object.keys(originalStyles), ...Object.keys(currentStyles)]);
  const targetHash = computeTargetHash({
    selector: targetSelector,
    sourceLocation,
    styles: currentStyles,
    htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
  });

  for (const prop of allProps) {
    const before = (originalStyles[prop] || '').trim();
    const after = (currentStyles[prop] || '').trim();

    if (before !== after && after !== '') {
      const tailwindSuggestion = mapStyleToTailwind(prop, after);
      mutations.push({
        id: genMutationId(),
        type: 'STYLE_CHANGE',
        targetSelector,
        sourceLocation,
        htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
        property: prop,
        before,
        after,
        tailwindSuggestion,
        targetHash,
      });
    }
  }

  return mutations;
}

export function computeClassDiff(
  originalClasses: string[],
  currentClasses: string[],
  targetSelector: string,
  sourceLocation?: SourceLocation,
  htmlSnippet?: string
): MutationRecord[] {
  const beforeSet = new Set(originalClasses.filter(Boolean));
  const afterSet = new Set(currentClasses.filter(Boolean));

  const added = [...afterSet].filter((c) => !beforeSet.has(c));
  const removed = [...beforeSet].filter((c) => !afterSet.has(c));

  const mutations: MutationRecord[] = [];

  if (added.length > 0 || removed.length > 0) {
    mutations.push({
      id: genMutationId(),
      type: 'CLASS_CHANGE',
      targetSelector,
      sourceLocation,
      htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
      before: originalClasses.join(' '),
      after: currentClasses.join(' '),
      targetHash: computeTargetHash({
        selector: targetSelector,
        sourceLocation,
        classes: currentClasses,
        htmlSnippet: htmlSnippet || sourceLocation?.htmlSnippet,
      }),
      details: {
        added,
        removed,
      },
    });
  }

  return mutations;
}

export function formatBatchSummary(batch: VisualEditBatch): string {
  const lines: string[] = [];
  const revHash = batch.revisionHash || computeBatchRevisionHash(batch);
  lines.push(`### Visual Edit Batch: ${batch.id}`);
  lines.push(`**Route**: \`${batch.route}\`${batch.pageTitle ? ` ("${batch.pageTitle}")` : ''}`);
  if (batch.url) {
    lines.push(`**URL**: \`${batch.url}\``);
  }
  const metaParts: string[] = [`Revision Hash: \`${revHash}\``];
  if (batch.reviewMode) {
    metaParts.push(`Mode: \`${batch.reviewMode}\``);
  }
  if (typeof batch.latestCursor === 'number') {
    metaParts.push(`Cursor: \`${batch.latestCursor}\``);
  }
  lines.push(`**Metadata**: ${metaParts.join(' • ')}`);

  if (batch.stale) {
    lines.push(`> [!WARNING]\n> **Stale State Warning**: ${batch.staleReason || 'The browser DOM was modified after this snapshot was taken. Re-verify before overwriting.'}`);
  }

  if (batch.pagesVisited && batch.pagesVisited.length > 1) {
    lines.push(`**Pages Edited**: ${batch.pagesVisited.map((p) => `\`${p}\``).join(', ')}`);
  }

  if (batch.userPrompt) {
    lines.push(`**User Intent**: "${batch.userPrompt}"`);
  }

  if (batch.primarySource) {
    const s = batch.primarySource;
    const fileRef = s.fileName ? `${s.fileName}${s.lineNumber ? `:${s.lineNumber}` : ''}` : s.selector;
    const compRef = s.componentName ? ` (<${s.componentName}>)` : '';
    lines.push(`**Primary Target**: \`${fileRef}\`${compRef}`);
  }

  const normBatchRoute = normalizeRoute(batch.route);
  const formatPageTag = (pathname?: string): string =>
    pathname && normalizeRoute(pathname) !== normBatchRoute ? ` [Page: \`${pathname}\`]` : '';

  if (batch.mutations && batch.mutations.length > 0) {
    lines.push(`\n**Visual Modifications (${batch.mutations.length} edits)**:`);

    for (const m of batch.mutations) {
      const loc = m.sourceLocation?.fileName
        ? `\`${m.sourceLocation.fileName}:${m.sourceLocation.lineNumber || 1}\``
        : m.sourceLocation?.componentName
        ? `\`<${m.sourceLocation.componentName}>\``
        : `\`${m.targetSelector}\``;

      const pageTag = formatPageTag(m.pathname);
      const hashTag = m.targetHash ? ` *(hash: \`${m.targetHash}\`)*` : '';
      const snippet = m.htmlSnippet || m.sourceLocation?.htmlSnippet;

      switch (m.type) {
        case 'TEXT_EDIT':
          lines.push(`- **Text Change** on ${loc}${pageTag}${hashTag}:`);
          if (snippet) lines.push(`  - Element: \`${snippet}\``);
          lines.push(`  - Before: \`"${m.before}"\``);
          lines.push(`  - After:  \`"${m.after}"\``);
          break;
        case 'STYLE_CHANGE': {
          const tw = m.tailwindSuggestion ? ` *(Tailwind suggestion: \`${m.tailwindSuggestion}\`)*` : '';
          lines.push(`- **Style** \`${m.property}\` on ${loc}${pageTag}: \`${m.before}\` -> \`${m.after}\`${tw}${hashTag}`);
          if (snippet) lines.push(`  - Element: \`${snippet}\``);
          break;
        }
        case 'CLASS_CHANGE':
          lines.push(`- **Classes** on ${loc}${pageTag}${hashTag}:`);
          if (snippet) lines.push(`  - Element: \`${snippet}\``);
          if (m.details?.added?.length) lines.push(`  - Added: \`${m.details.added.join(', ')}\``);
          if (m.details?.removed?.length) lines.push(`  - Removed: \`${m.details.removed.join(', ')}\``);
          break;
        case 'DOM_INSERT':
          lines.push(`- **Insert Element** after ${loc}${pageTag}: \`${m.after}\``);
          break;
        case 'DOM_REMOVE':
          lines.push(`- **Remove Element** on ${loc}${pageTag}: \`${m.before}\``);
          break;
        case 'DOM_REORDER':
          lines.push(`- **Reorder Sibling** on ${loc}${pageTag}: Moved from index ${m.before} to index ${m.after}`);
          break;
        case 'THEME_CHANGE':
          lines.push(`- **Global Theme Token** \`${m.property}\`: Set to \`${m.after}\``);
          break;
      }
    }
  }

  if (batch.annotations && batch.annotations.length > 0) {
    lines.push(`\n**Comments & Annotations (${batch.annotations.length} items)**:`);
    for (const a of batch.annotations) {
      const loc = a.sourceLocation?.fileName
        ? `\`${a.sourceLocation.fileName}:${a.sourceLocation.lineNumber || 1}\``
        : a.sourceLocation?.componentName
        ? `\`<${a.sourceLocation.componentName}>\``
        : a.targetSelector ? `\`${a.targetSelector}\`` : '`Area`';

      const snippet = a.htmlSnippet || a.sourceLocation?.htmlSnippet;
      const annPageTag = formatPageTag(a.pathname);
      const idTag = a.id ? ` *(id: \`${a.id}\`)*` : '';

      if (a.type === 'voice') {
        if (a.voiceSections && a.voiceSections.length > 0) {
          lines.push(`- **Sectioned Voice Walkthrough (${a.voiceSections.length} section${a.voiceSections.length > 1 ? 's' : ''})**${annPageTag}${idTag}:`);
          for (const sec of a.voiceSections) {
            const secTargets = sec.targets.length > 0
              ? sec.targets.map((t) => `\`${t.sourceLocation?.fileName ? `${t.sourceLocation.fileName}:${t.sourceLocation.lineNumber || 1}` : t.targetSelector}\``).join(' & ')
              : '`General Page`';
            lines.push(`  - **[Section ${sec.order}]** (${secTargets}): "${sec.transcript}"`);
          }
        } else {
          const targetCount = a.targets ? a.targets.length : 0;
          lines.push(`- **Voice Walkthrough${targetCount > 0 ? ` on ${targetCount} target${targetCount > 1 ? 's' : ''}` : ''}**${annPageTag}${idTag}: "${a.comment}"`);
          if (a.targets && a.targets.length > 0) {
            lines.push(`  **Referenced Targets:**`);
            a.targets.forEach((t, i) => {
              const tLoc = t.sourceLocation?.fileName
                ? `\`${t.sourceLocation.fileName}:${t.sourceLocation.lineNumber || 1}\``
                : '';
              const comp = t.sourceLocation?.componentName
                ? `(\`<${t.sourceLocation.componentName}>\`)`
                : t.targetSelector
                ? `(\`${t.targetSelector}\`)`
                : '';
              const targetHeading = [tLoc, comp].filter(Boolean).join(' ');
              const targetPageTag = formatPageTag(t.pathname);
              lines.push(`  - **[Target ${i + 1}]**${targetHeading ? `: ${targetHeading}` : ''}${targetPageTag}`);
              const tSnippet = t.htmlSnippet || t.sourceLocation?.htmlSnippet;
              if (tSnippet) {
                const clean = tSnippet.replace(/\s+/g, ' ').trim();
                const snippetClean = clean.length > 80 ? clean.slice(0, 77) + '...' : clean;
                lines.push(`    - Element: \`${snippetClean}\``);
              }
            });
          }
        }
      } else if (a.targets && a.targets.length > 1) {
        const targetLabels = a.targets.map((t) => {
          if (t.sourceLocation?.fileName) {
            return `\`${t.sourceLocation.fileName}:${t.sourceLocation.lineNumber || 1}\``;
          }
          if (t.sourceLocation?.componentName) {
            return `\`<${t.sourceLocation.componentName}>\``;
          }
          return t.targetSelector ? `\`${t.targetSelector}\`` : '`Element`';
        });

        lines.push(`- **Comment on ${a.targets.length} elements** (${targetLabels.join(' & ')})${annPageTag}${idTag}: "${a.comment}"`);
        a.targets.forEach((t, i) => {
          const tLoc = t.sourceLocation?.fileName
            ? `\`${t.sourceLocation.fileName}:${t.sourceLocation.lineNumber || 1}\``
            : t.sourceLocation?.componentName
            ? `\`<${t.sourceLocation.componentName}>\``
            : t.targetSelector ? `\`${t.targetSelector}\`` : '`Element`';
          const tSnippet = t.htmlSnippet || t.sourceLocation?.htmlSnippet;
          if (tSnippet) {
            lines.push(`  - Target ${i + 1} (${tLoc}): \`${tSnippet}\``);
          } else {
            lines.push(`  - Target ${i + 1}: ${tLoc}`);
          }
        });
      } else if (a.selectedText) {
        lines.push(`- **Comment on text selection** on ${loc}${annPageTag}${idTag}: "${a.comment}"`);
        lines.push(`  - Selected text: \`"${a.selectedText}"\``);
      } else if (a.type === 'screenshot' || a.screenshot) {
        lines.push(`- **Visual Screenshot Attached** on ${loc}${annPageTag}${idTag}: "${a.comment}"`);
      } else if (a.author === 'agent') {
        lines.push(`- **Agent Pin (${a.agentId || 'LUX Agent'})** on ${loc}${annPageTag}${idTag}: "${a.comment}"`);
      } else {
        lines.push(`- **Comment** on ${loc}${annPageTag}${idTag}: "${a.comment}"`);
      }
      if (!a.targets || a.targets.length <= 1) {
        if (snippet) {
          lines.push(`  - Element: \`${snippet}\``);
        }
      }
      if (a.thread && a.thread.length > 0) {
        lines.push(`  - **Thread history**:`);
        for (const msg of a.thread) {
          const speaker = msg.author === 'agent' ? (msg.agentId || 'Agent') : 'User (follow-up)';
          lines.push(`    - **${speaker}**: "${msg.message}"`);
        }
      }
    }
  }

  if (batch.voiceReviews && batch.voiceReviews.length > 0) {
    lines.push(`\n**Voice Walkthrough (${batch.voiceReviews.length} recording${batch.voiceReviews.length > 1 ? 's' : ''})**:`);
    for (const v of batch.voiceReviews) {
      const durationSec = v.durationMs ? `${Math.round(v.durationMs / 1000)}s` : undefined;
      const meta = [v.pathname || v.url, durationSec].filter(Boolean).join(' • ');
      if (meta) {
        lines.push(`- *(${meta})*`);
      }
      if (v.sections && v.sections.length > 0) {
        for (const sec of v.sections) {
          const secTargets = sec.targets.length > 0
            ? sec.targets.map((t) => `\`${t.targetSelector}\``).join(' & ')
            : '`General Page`';
          lines.push(`  - **[Section ${sec.order}]** (${secTargets}): "${sec.transcript}"`);
        }
      } else {
        lines.push(`> "${v.annotatedTranscript || v.transcript}"`);
      }

      if (v.pins && v.pins.length > 0) {
        lines.push(`\n**Referenced Targets:**`);
        for (const pin of v.pins) {
          const loc = pin.sourceLocation?.fileName
            ? `\`${pin.sourceLocation.fileName}:${pin.sourceLocation.lineNumber || 1}\``
            : '';
          const comp = pin.sourceLocation?.componentName
            ? `(\`<${pin.sourceLocation.componentName}>\`)`
            : pin.targetSelector
            ? `(\`${pin.targetSelector}\`)`
            : '';
          const targetHeading = [loc, comp].filter(Boolean).join(' ');
          lines.push(`- **[Target ${pin.order}]**${targetHeading ? `: ${targetHeading}` : ''}`);
          if (pin.htmlSnippet) {
            const clean = pin.htmlSnippet.replace(/\s+/g, ' ').trim();
            const snippet = clean.length > 80 ? clean.slice(0, 77) + '...' : clean;
            lines.push(`  - Element: \`${snippet}\``);
          }
        }
      }
    }
  }

  if (batch.variantDecisions && batch.variantDecisions.length > 0) {
    lines.push(`\n**Approved Component Variants (${batch.variantDecisions.length} decision${batch.variantDecisions.length > 1 ? 's' : ''})**:`);
    for (const d of batch.variantDecisions) {
      lines.push(`- **Target \`${d.targetSelector}\`** (${d.label || d.setId}): Selected **${d.variantName}** (\`${d.selectedVariantId}\`)`);
      if (d.rationale) lines.push(`  - Rationale: ${d.rationale}`);
      if (d.userNote) lines.push(`  - User Note: "${d.userNote}"`);
      if (d.variant.classes?.add?.length) lines.push(`  - Classes to Add: \`${d.variant.classes.add.join(' ')}\``);
      if (d.variant.classes?.remove?.length) lines.push(`  - Classes to Remove: \`${d.variant.classes.remove.join(' ')}\``);
      if (d.variant.styles && Object.keys(d.variant.styles).length > 0) {
        lines.push(`  - Styles: \`${JSON.stringify(d.variant.styles)}\``);
      }
      if (d.variant.text !== undefined) {
        lines.push(`  - Text: "${d.variant.text}"`);
      }
      if (d.variant.html) {
        lines.push(`  - Replacement HTML: \`${d.variant.html.slice(0, 240)}${d.variant.html.length > 240 ? '...' : ''}\``);
      }
    }
  }

  return lines.join('\n');
}

export function formatVoiceTargetTag(pin: VoiceTargetPin): string {
  return `[Target ${pin.order}]`;
}
