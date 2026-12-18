import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card } from '../src/components/Screen';
import { Amount, Txt } from '../src/components/Txt';
import { Button } from '../src/components/Button';
import { Empty, ErrorView, Loading } from '../src/components/States';
import { useBusinessId } from '../src/features/session/store';
import { useManualTransfers, useMarkReconciled } from '../src/features/recon/hooks';
import { formatVND } from '../src/lib/money';
import { addDays, formatDayLong, formatTimeVN, vnDay } from '../src/lib/time';
import { font, space } from '../src/theme/tokens';
import { vi } from '../src/i18n/vi';

/**
 * Đối soát chuyển khoản (bản lưu trên máy, sau mã PIN chủ quán): mỗi đơn chuyển khoản được bấm "Tôi đã thấy tiền về"
 * hiện kèm giờ và ai bấm; chủ quán mở app ngân hàng, thấy đúng khoản thì bấm "Đã khớp".
 */
export default function DoiSoat() {
  const businessId = useBusinessId();
  const today = vnDay();
  const [day, setDay] = useState(today);
  const q = useManualTransfers(businessId, day);
  const mark = useMarkReconciled(businessId);
  const rows = q.data ?? [];
  const pending = rows.filter((r) => !r.reconciled_at).length;

  return (
    <Screen back={{ label: vi.common.home, href: '/trang-chinh' }} maxWidth={720}>
      <Txt variant="heading">{vi.local.reconTitle}</Txt>
      <Txt tone="secondary">{vi.local.reconBody}</Txt>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Button kind="secondary" label={vi.journal.prevDay} onPress={() => setDay(addDays(day, -1))} style={{ flex: 1 }} />
        <Button
          kind="secondary"
          label={vi.journal.nextDay}
          disabled={day >= today}
          onPress={() => setDay(addDays(day, 1))}
          style={{ flex: 1 }}
        />
      </View>
      <Txt variant="title">{formatDayLong(day)}</Txt>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && rows.length === 0 ? <Empty text={vi.local.reconEmpty} /> : null}
      {rows.length > 0 ? (
        <Txt variant="bodyStrong" tone={pending > 0 ? 'warn' : 'success'}>
          {pending > 0 ? vi.local.reconNotYet(pending) : vi.local.reconAllDone}
        </Txt>
      ) : null}
      {mark.error ? <ErrorView error={mark.error} /> : null}
      {rows.map((r) => {
        const who = r.confirmed_by_owner ? vi.local.reconWhoOwner : r.confirmed_by_name ?? vi.local.reconWhoStaff;
        return (
          <Card key={r.id} tone={r.reconciled_at ? 'success' : 'warn'} style={{ gap: space.sm }}>
            <Amount value={formatVND(r.total_amount)} size={font.size.amountSmall} center={false} />
            <Txt>{vi.local.reconLine(formatTimeVN(r.manual_confirmed_at), r.order_code, who)}</Txt>
            {r.reconciled_at ? (
              <Txt tone="success" variant="bodyStrong">
                {vi.local.reconOkDone}
              </Txt>
            ) : (
              <Button
                label={vi.local.reconOk}
                busy={mark.isPending && mark.variables === r.id}
                onPress={() => mark.mutate(r.id)}
              />
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
