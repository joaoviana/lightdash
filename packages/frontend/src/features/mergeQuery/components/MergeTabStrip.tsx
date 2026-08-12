import { FeatureFlags } from '@lightdash/common';
import { ActionIcon, Group, SegmentedControl, Tooltip } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { type FC } from 'react';
import MantineIcon from '../../../components/common/MantineIcon';
import { useExplore } from '../../../hooks/useExplore';
import { useServerFeatureFlag } from '../../../hooks/useServerOrClientFeatureFlag';
import { selectTableName, useExplorerSelector } from '../../explorer/store';
import { useMergeSafe } from '../context/useMerge';
import styles from './MergeTabStrip.module.css';

/**
 * The merge entry point: a tab strip above the sidebar's field tree.
 *
 * Solo, the strip is the current query's tab and a ghost "+" that starts a
 * merge. With a second query it becomes two tabs that swap the field tree
 * between the queries — and the "+" disappears, because a merge joins
 * exactly two.
 */
export const MergeTabStrip: FC = () => {
    const { data: mergeFlag } = useServerFeatureFlag(FeatureFlags.MergeQueries);
    const tableName = useExplorerSelector(selectTableName);
    const merge = useMergeSafe();
    const { data: exploreA } = useExplore(tableName, {
        refetchOnMount: false,
    });
    const { data: exploreB } = useExplore(
        merge?.queryB.exploreName ?? undefined,
        { refetchOnMount: false },
    );

    if (!merge || !tableName || mergeFlag?.enabled !== true) return null;

    const labelA = exploreA?.label ?? 'Query A';

    if (!merge.isMerging) {
        if (merge.readOnly) return null;
        return (
            <Group gap="xs" wrap="nowrap">
                <SegmentedControl
                    size="xs"
                    radius="md"
                    value="a"
                    data={[{ value: 'a', label: labelA }]}
                />
                <Tooltip label="Add Query B" position="right" withinPortal>
                    <ActionIcon
                        className={styles.ghostAdd}
                        variant="default"
                        radius="xl"
                        size={24}
                        onClick={merge.addQuery}
                        aria-label="Add Query B"
                        data-testid="MergeTabStrip/AddQueryB"
                    >
                        <MantineIcon icon={IconPlus} size={14} />
                    </ActionIcon>
                </Tooltip>
            </Group>
        );
    }

    const labelB = exploreB?.label ?? 'Query B';
    const collide = labelA === labelB;

    return (
        <SegmentedControl
            size="xs"
            radius="md"
            value={merge.focus}
            onChange={(value) => {
                if (value === 'a' || value === 'b') merge.setFocus(value);
            }}
            data={[
                { value: 'a', label: collide ? `${labelA} (A)` : labelA },
                { value: 'b', label: collide ? `${labelB} (B)` : labelB },
            ]}
        />
    );
};
