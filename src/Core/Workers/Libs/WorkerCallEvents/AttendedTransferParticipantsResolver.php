<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

/** Resolves the two surviving parties of an attended transfer from its CDR legs. */
final class AttendedTransferParticipantsResolver
{
    /**
     * @param iterable<object> $rows
     * @param list<string> $transfererChannels
     * @param list<string> $transfereeChannels
     * @param list<string> $transferTargetChannels
     * @return array<string, mixed>|null
     */
    public static function resolve(
        iterable $rows,
        array $transfererChannels,
        array $transfereeChannels = [],
        array $transferTargetChannels = []
    ): ?array {
        $transfererChannels = self::normalizeChannels($transfererChannels);
        if ($transfererChannels === []) {
            return null;
        }
        $transfereeChannels = self::normalizeChannels($transfereeChannels);
        $transferTargetChannels = self::normalizeChannels($transferTargetChannels);
        $transferers = array_fill_keys($transfererChannels, true);
        $sourceCandidates = [];
        $destinationCandidates = [];

        foreach ($rows as $row) {
            if ((string)($row->answer ?? '') === '') {
                continue;
            }

            $srcChannel = (string)($row->src_chan ?? '');
            $dstChannel = (string)($row->dst_chan ?? '');
            $srcIsTransferer = isset($transferers[$srcChannel]);
            $dstIsTransferer = isset($transferers[$dstChannel]);
            if ($srcIsTransferer === $dstIsTransferer) {
                continue;
            }

            $uniqueId = (string)($row->UNIQUEID ?? '');
            if ($uniqueId === '') {
                continue;
            }

            if ($dstIsTransferer && $srcChannel !== '') {
                $sourceCandidates[$uniqueId] = [
                    'src_chan' => $srcChannel,
                    'src_num' => (string)($row->src_num ?? ''),
                    'src_name' => (string)($row->src_name ?? ''),
                    'src_call_id' => (string)($row->src_call_id ?? ''),
                    'did' => (string)($row->did ?? ''),
                ];
            } elseif (
                $srcIsTransferer
                && $dstChannel !== ''
            ) {
                $destinationCandidates[$uniqueId] = [
                    'dst_chan' => $dstChannel,
                    'dst_num' => (string)($row->dst_num ?? ''),
                    'dst_name' => (string)($row->dst_name ?? ''),
                    'dst_call_id' => (string)($row->dst_call_id ?? ''),
                    'did' => (string)($row->did ?? ''),
                    'endtime' => (string)($row->endtime ?? ''),
                ];
            }
        }

        $exactSources = array_filter(
            $sourceCandidates,
            static fn(array $candidate): bool => in_array(
                $candidate['src_chan'],
                $transfereeChannels,
                true
            )
        );
        if ($exactSources !== []) {
            $sourceCandidates = $exactSources;
        }

        $exactDestinations = array_filter(
            $destinationCandidates,
            static fn(array $candidate): bool => in_array(
                $candidate['dst_chan'],
                $transferTargetChannels,
                true
            )
        );
        if ($exactDestinations !== []) {
            $destinationCandidates = $exactDestinations;
        } else {
            // Without an exact CEL target, an open answered leg is safer than an
            // already completed service leg such as Queue:2001.
            $destinationCandidates = array_filter(
                $destinationCandidates,
                static fn(array $candidate): bool => $candidate['endtime'] === ''
            );
        }

        if (count($sourceCandidates) !== 1 || count($destinationCandidates) !== 1) {
            return null;
        }

        $sourceUniqueId = array_key_first($sourceCandidates);
        $destinationUniqueId = array_key_first($destinationCandidates);
        $source = $sourceCandidates[$sourceUniqueId];
        $destination = $destinationCandidates[$destinationUniqueId];
        unset($destination['endtime']);

        return [
            'src_chan' => $source['src_chan'],
            'src_num' => $source['src_num'],
            'src_name' => $source['src_name'],
            'src_call_id' => $source['src_call_id'],
            'dst_chan' => $destination['dst_chan'],
            'dst_num' => $destination['dst_num'],
            'dst_name' => $destination['dst_name'],
            'dst_call_id' => $destination['dst_call_id'],
            'did' => $source['did'] !== '' ? $source['did'] : $destination['did'],
            'selected_uniqueids' => [$sourceUniqueId, $destinationUniqueId],
        ];
    }

    /**
     * Resolves the two parties an attended transfer leaves talking when it joins two calls
     * with different linkedids: the call the transferer had with the transferee and the
     * consultation call.
     *
     * Each call gives one party: the other side of its open leg with the transferer. The party
     * of the earlier call keeps its side of the row, the party of the later call takes the
     * other one. When the transferer called one party and was called by the other, every party
     * keeps its side. When the transferer called both (or was called by both), the later party
     * moves to the other side, whichever of the two dialogs the phone sent the REFER on.
     *
     * The joined call keeps the linkedid of the earlier call: Asterisk gives the channels of a
     * bridge its oldest linkedid. The transferee may come from either call (it is the party
     * of the dialog the REFER came on), so its linkedid is not necessarily the one that stays.
     *
     * @param iterable<object> $rows Rows of both calls.
     * @param list<string> $transfererChannels The transferer's channels in both calls.
     * @param list<string> $celChannels Transferee and transfer target channels named by CEL.
     * @param string $transfereeLinkedId Linkedid of the transferee's call; breaks a start tie.
     * @return array{
     *     parties: array<string, string>|null,
     *     linkedid: string|null,
     *     stop_channels: list<string>
     * } parties and linkedid are null when the two calls do not give exactly one party each;
     *   linkedid is the one the joined call keeps; stop_channels are the parties of every open
     *   leg with the transferer.
     */
    public static function resolveAcrossCalls(
        iterable $rows,
        array $transfererChannels,
        array $celChannels,
        string $transfereeLinkedId
    ): array {
        $transferers = array_fill_keys(self::normalizeChannels($transfererChannels), true);
        $celParties = array_fill_keys(self::normalizeChannels($celChannels), true);
        $partiesByCall = [];
        $stopChannels = [];

        foreach ($rows as $row) {
            if ((string)($row->endtime ?? '') !== '') {
                continue;
            }
            $srcChannel = (string)($row->src_chan ?? '');
            $dstChannel = (string)($row->dst_chan ?? '');
            $srcIsTransferer = isset($transferers[$srcChannel]);
            if ($srcIsTransferer === isset($transferers[$dstChannel])) {
                continue;
            }
            $side = $srcIsTransferer ? 'dst' : 'src';
            $channel = $srcIsTransferer ? $dstChannel : $srcChannel;
            if ($channel === '') {
                continue;
            }
            $stopChannels[$channel] = true;
            $partiesByCall[(string)($row->linkedid ?? '')][] = [
                'side' => $side,
                'chan' => $channel,
                'num' => (string)($row->{$side . '_num'} ?? ''),
                'name' => (string)($row->{$side . '_name'} ?? ''),
                'call_id' => (string)($row->{$side . '_call_id'} ?? ''),
                'did' => (string)($row->did ?? ''),
                'start' => (string)($row->start ?? ''),
                'answered' => (string)($row->answer ?? '') !== '',
                'named_by_cel' => isset($celParties[$channel]),
                'linkedid' => (string)($row->linkedid ?? ''),
            ];
        }

        $result = ['parties' => null, 'linkedid' => null, 'stop_channels' => array_keys($stopChannels)];
        if (count($partiesByCall) !== 2) {
            return $result;
        }

        $parties = array_map([self::class, 'pickCallParty'], array_values($partiesByCall));
        usort(
            $parties,
            static fn(array $a, array $b): int => [$a['start'], $a['linkedid'] !== $transfereeLinkedId]
                <=> [$b['start'], $b['linkedid'] !== $transfereeLinkedId]
        );
        [$earlier, $later] = $parties;
        $sides = $earlier['side'] === 'src'
            ? ['src' => $earlier, 'dst' => $later]
            : ['src' => $later, 'dst' => $earlier];

        $result['parties'] = [
            'src_chan' => $sides['src']['chan'],
            'src_num' => $sides['src']['num'],
            'src_name' => $sides['src']['name'],
            'src_call_id' => $sides['src']['call_id'],
            'dst_chan' => $sides['dst']['chan'],
            'dst_num' => $sides['dst']['num'],
            'dst_name' => $sides['dst']['name'],
            'dst_call_id' => $sides['dst']['call_id'],
            'did' => $sides['src']['did'] !== '' ? $sides['src']['did'] : $sides['dst']['did'],
        ];
        $result['linkedid'] = $earlier['linkedid'];

        return $result;
    }

    /**
     * The party a call gives when several of its legs are still open with the transferer
     * (a parallel leg not closed yet): the answered one, then the one CEL names, then the
     * latest.
     *
     * @param non-empty-list<array<string, mixed>> $candidates
     * @return array<string, mixed>
     */
    private static function pickCallParty(array $candidates): array
    {
        usort(
            $candidates,
            static fn(array $a, array $b): int => [$b['answered'], $b['named_by_cel'], $b['start']]
                <=> [$a['answered'], $a['named_by_cel'], $a['start']]
        );

        return $candidates[0];
    }

    /**
     * @param list<mixed> $channels
     * @return list<string>
     */
    private static function normalizeChannels(array $channels): array
    {
        return array_values(array_unique(array_filter(
            $channels,
            static fn(mixed $channel): bool => is_string($channel) && $channel !== ''
        )));
    }
}
