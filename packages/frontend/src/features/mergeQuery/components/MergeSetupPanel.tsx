import { FeatureFlags, getItemId, MergeJoinType } from '@lightdash/common';
import {
    ActionIcon,
    Anchor,
    Group,
    Paper,
    SegmentedControl,
    Stack,
    Text,
    Tooltip,
    UnstyledButton,
} from '@mantine/core';
import {
    IconAlertTriangle,
    IconInfoCircle,
    IconPlus,
    IconX,
} from '@tabler/icons-react';
import { useEffect, useRef, useState, type FC } from 'react';
import FieldSelect from '../../../components/common/FieldSelect';
import MantineIcon from '../../../components/common/MantineIcon';
import { useServerFeatureFlag } from '../../../hooks/useServerOrClientFeatureFlag';
import {
    selectMetricQuery,
    selectTableName,
    useExplorerSelector,
} from '../../explorer/store';
import { EMPTY_MERGE } from '../constants';
import { useMergeSafe } from '../context/useMerge';
import { useMergeSetup } from '../hooks/useMergeSetup';
import styles from './MergeSetupPanel.module.css';

/**
 * One query, as something you focus rather than a card with a badge in it.
 *
 * The accent arrives on the whole token when it is the one being edited. A
 * rail down one edge said the same thing in a way that fought every other
 * bordered thing on the page.
 */
const QueryToken: FC<{
    accent: string;
    tint: string;
    name: string;
    meta: string;
    isActive: boolean;
    onFocus: () => void;
    onHover: (hovering: boolean) => void;
}> = ({ accent, tint, name, meta, isActive, onFocus, onHover }) => (
    <UnstyledButton
        className={styles.query}
        data-active={isActive}
        onClick={onFocus}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        style={{
            '--merge-accent': accent,
            '--merge-tint': tint,
        }}
    >
        <span className={styles.dot} />
        <span className={styles.queryLine}>
            <Text className={styles.queryName} span truncate>
                {name}
            </Text>
            <Text className={styles.queryMeta} span truncate>
                {meta}
            </Text>
        </span>
    </UnstyledButton>
);

/** Guidance as a line of text. A coloured box for every hint is a lot to read. */
const Note: FC<{ tone: 'muted' | 'warn'; children: React.ReactNode }> = ({
    tone,
    children,
}) => (
    <div className={styles.note}>
        <MantineIcon
            className={styles.noteIcon}
            icon={tone === 'warn' ? IconAlertTriangle : IconInfoCircle}
            color={tone === 'warn' ? 'orange.7' : 'gray.6'}
        />
        <Text size="xs" c={tone === 'warn' ? undefined : 'dimmed'}>
            {children}
        </Text>
    </div>
);

/**
 * Merging changes what the query is, so this sits above the controls that
 * narrow it rather than beside the results it produces.
 */
export const MergeSetupPanel: FC = () => {
    const { data: mergeFlag } = useServerFeatureFlag(FeatureFlags.MergeQueries);
    const tableName = useExplorerSelector(selectTableName);
    const metricQuery = useExplorerSelector(selectMetricQuery);
    const mergeContext = useMergeSafe();
    const {
        isMerging,
        readOnly,
        wasRestored,
        focus,
        queryB,
        joinType,
        removeQuery,
        setFocus,
        setJoinField,
        addJoinPart,
        removeJoinPart,
        setJoinType,
    } = mergeContext ?? EMPTY_MERGE;
    const { isRunning, runErrors, mergeResults } = mergeContext ?? {};

    const {
        effectiveParts,
        labelFor,
        fanOut,
        joinKeyErrors,
        joinFieldLabel,
        joinItemsA,
        joinItemsB,
        exploreALabel,
        exploreBLabel,
        isIncomplete,
        blockingReason,
        canRun,
        handleRun,
    } = useMergeSetup();

    const [highlight, setHighlight] = useState<'a' | 'b' | null>(null);

    // Named for what survives, and explained in the terms of this merge: which
    // key, and which tables. "Full outer" is the mechanism, not the meaning.
    const thisQuery = exploreALabel || 'this query';
    const otherQuery = exploreBLabel || 'the other query';
    const keepOptions = [
        {
            value: MergeJoinType.FULL,
            label: 'Everything',
            help: `Every ${joinFieldLabel} from either query. Where one side has no match, its columns are blank.`,
        },
        {
            value: MergeJoinType.LEFT,
            label: thisQuery,
            help: `Only the ${joinFieldLabel} values in ${thisQuery}. Anything found solely in ${otherQuery} is dropped.`,
        },
        {
            value: MergeJoinType.INNER,
            label: 'Matches',
            help: `Only the ${joinFieldLabel} values in both ${thisQuery} and ${otherQuery}. Everything unmatched is dropped.`,
        },
    ];
    const activeKeep =
        keepOptions.find((option) => option.value === joinType) ??
        keepOptions[0];
    const mergeError = mergeResults?.results.error ?? null;

    // A merge that arrived with the chart has to run itself. Without this a
    // saved merged chart opens showing Query A's results — the wrong numbers,
    // presented as the chart that was saved.
    const hasAutoRun = useRef(false);
    useEffect(() => {
        if (!wasRestored || hasAutoRun.current || isRunning) return;
        if (!canRun || mergeResults) return;
        hasAutoRun.current = true;
        handleRun();
    }, [wasRestored, canRun, isRunning, mergeResults, handleRun]);

    if (!mergeContext || !tableName || mergeFlag?.enabled !== true) return null;
    if (!isMerging) return null;

    return (
        <Paper withBorder radius="md" p="sm" className={styles.panel}>
            <Stack gap="xs">
                <Group gap="xs">
                    <Text className={styles.title}>Merge</Text>
                    <Text size="xs" c="dimmed">
                        one row per join key, from two queries
                    </Text>
                    {!readOnly && (
                        <Tooltip label="Remove the second query" withinPortal>
                            <ActionIcon
                                className={styles.spacer}
                                variant="subtle"
                                size="sm"
                                onClick={removeQuery}
                                aria-label="Remove the second query"
                            >
                                <MantineIcon icon={IconX} />
                            </ActionIcon>
                        </Tooltip>
                    )}
                </Group>

                <div className={styles.relation} data-highlight={highlight}>
                    <QueryToken
                        accent="var(--mantine-color-blue-5)"
                        tint="var(--mantine-color-blue-light)"
                        name={exploreALabel}
                        meta={`${metricQuery.metrics.length} metrics · ${metricQuery.dimensions.length} dimensions`}
                        isActive={!readOnly && focus === 'a'}
                        onFocus={() => {
                            if (!readOnly) setFocus('a');
                        }}
                        onHover={(on) =>
                            setHighlight(on && !readOnly ? 'a' : null)
                        }
                    />

                    <div className={styles.join}>
                        <span className={styles.joinLabel}>joined on</span>
                        {readOnly
                            ? effectiveParts.map((part, index) => (
                                  <Text
                                      size="xs"
                                      // eslint-disable-next-line react/no-array-index-key
                                      key={index}
                                  >
                                      {part.fieldA
                                          ? labelFor(part.fieldA)
                                          : '?'}{' '}
                                      ={' '}
                                      {part.fieldB
                                          ? labelFor(part.fieldB)
                                          : '?'}
                                  </Text>
                              ))
                            : null}
                        {!readOnly &&
                            effectiveParts.map((part, index) => (
                                <div
                                    className={styles.joinRow}
                                    // eslint-disable-next-line react/no-array-index-key
                                    key={index}
                                >
                                    <FieldSelect
                                        className={styles.side}
                                        data-side="a"
                                        size="xs"
                                        placeholder="field in this query"
                                        hasGrouping
                                        items={joinItemsA}
                                        item={joinItemsA.find(
                                            (candidate) =>
                                                getItemId(candidate) ===
                                                part.fieldA,
                                        )}
                                        onChange={(value) =>
                                            setJoinField(
                                                index,
                                                'fieldA',
                                                value ? getItemId(value) : null,
                                            )
                                        }
                                    />
                                    <span className={styles.equals}>=</span>
                                    <FieldSelect
                                        className={styles.side}
                                        data-side="b"
                                        size="xs"
                                        placeholder={
                                            joinItemsB.length === 0
                                                ? 'pick a field first'
                                                : 'field in the other query'
                                        }
                                        hasGrouping
                                        items={joinItemsB}
                                        item={joinItemsB.find(
                                            (candidate) =>
                                                getItemId(candidate) ===
                                                part.fieldB,
                                        )}
                                        onChange={(value) =>
                                            setJoinField(
                                                index,
                                                'fieldB',
                                                value ? getItemId(value) : null,
                                            )
                                        }
                                        disabled={joinItemsB.length === 0}
                                    />
                                    {effectiveParts.length > 1 ? (
                                        <ActionIcon
                                            variant="subtle"
                                            color="gray"
                                            size="sm"
                                            onClick={() =>
                                                removeJoinPart(index)
                                            }
                                            aria-label="Remove this key"
                                        >
                                            <MantineIcon icon={IconX} />
                                        </ActionIcon>
                                    ) : (
                                        <span />
                                    )}
                                </div>
                            ))}
                        {!readOnly && (
                            <Anchor
                                component="button"
                                type="button"
                                size="xs"
                                c="dimmed"
                                onClick={addJoinPart}
                                style={{ justifySelf: 'center' }}
                            >
                                <Group gap={4} wrap="nowrap">
                                    <MantineIcon icon={IconPlus} size={12} />
                                    match on another field
                                </Group>
                            </Anchor>
                        )}
                    </div>

                    <QueryToken
                        accent="var(--mantine-color-blue-5)"
                        tint="var(--mantine-color-blue-light)"
                        name={exploreBLabel ?? 'Pick a table'}
                        meta={
                            queryB.exploreName
                                ? `${queryB.metrics.length} metrics · ${queryB.dimensions.length} dimensions`
                                : 'click to choose its fields'
                        }
                        isActive={!readOnly && focus === 'b'}
                        onFocus={() => {
                            if (!readOnly) setFocus('b');
                        }}
                        onHover={(on) =>
                            setHighlight(on && !readOnly ? 'b' : null)
                        }
                    />
                </div>

                <div className={styles.footer}>
                    <Text size="xs" c="dimmed">
                        Keep
                    </Text>
                    {readOnly ? (
                        <Text size="xs" fw={500}>
                            {activeKeep.label}
                        </Text>
                    ) : null}
                    {!readOnly && (
                        <SegmentedControl
                            size="xs"
                            radius="md"
                            value={joinType}
                            onChange={(value) =>
                                setJoinType(value as MergeJoinType)
                            }
                            data={keepOptions.map((option) => ({
                                value: option.value,
                                label: (
                                    <Tooltip
                                        label={option.help}
                                        withinPortal
                                        position="bottom"
                                        openDelay={250}
                                        multiline
                                        w={260}
                                    >
                                        <span>{option.label}</span>
                                    </Tooltip>
                                ),
                            }))}
                        />
                    )}
                    {blockingReason && (
                        <Text size="xs" c="dimmed" className={styles.spacer}>
                            {blockingReason}
                        </Text>
                    )}
                </div>

                {/* What the current choice does, in the terms of this merge,
                    so the trade-off reads without hovering each option. */}
                <Note tone="muted">{activeKeep.help}</Note>

                {joinKeyErrors.map((error) => (
                    <Note key={error.kind} tone="warn">
                        {error.message}
                    </Note>
                ))}

                {!isIncomplete &&
                    fanOut.map(({ side, fields }) => (
                        <Note key={side} tone="warn">
                            Query {side.toUpperCase()} is split by{' '}
                            {fields.map(labelFor).join(' and ')}, which the
                            other query does not have. Merging would repeat the
                            other query's rows once per value. Remove{' '}
                            {fields.length === 1 ? 'it' : 'them'}, or select{' '}
                            {fields.length === 1 ? 'it' : 'them'} on both
                            queries and join on{' '}
                            {fields.length === 1 ? 'it' : 'them'}.
                        </Note>
                    ))}

                {(runErrors ?? []).map((error) => (
                    <Note
                        key={`${error.kind}-${error.sourceId ?? ''}`}
                        tone="warn"
                    >
                        {error.message}
                    </Note>
                ))}

                {mergeError && (
                    <Note tone="warn">
                        {mergeError.error?.message ?? 'Something went wrong'}
                    </Note>
                )}
            </Stack>
        </Paper>
    );
};
