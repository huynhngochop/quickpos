import { useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card } from '../src/components/Screen';
import { Amount, Txt } from '../src/components/Txt';
import { Button } from '../src/components/Button';
import { IconButton } from '../src/components/IconButton';
import { DemoBanner, OfflineBanner } from '../src/components/States';
import { ConfirmSheet } from '../src/components/ConfirmSheet';
import { useDebtors, useExpenses } from '../src/features/books/hooks';
import { useExpiringLots, useProducts } from '../src/features/shop/hooks';
import { isLowStock } from '../src/features/shop/inventory';
import { syncExpiryReminder } from '../src/features/notifications/expiryReminder';
import { lastBackupAt } from '../src/lib/localStore';
import { storageHealth } from '../src/lib/localEngine';
import { isStaffDevice } from '../src/lib/supabase';
import { usePlan } from '../src/features/plan/hooks';
import { AdBanner } from '../src/features/ads/AdBanner';
import { refreshStoreEntitlement, storeBillingEnabled } from '../src/features/plan/storeBilling';
import { syncHost } from '../src/features/lan/hostRuntime';
import { StaffBanner } from '../src/features/lan/StaffBanner';
import { useSession, useBusinessId } from '../src/features/session/store';
import { openOwnerScreen, useCanReview, useMainAccount } from '../src/features/session/hooks';
import { useDayTotals } from '../src/features/journal/hooks';
import { useReview } from '../src/features/review/hooks';
import { useUnreconciledCount } from '../src/features/recon/hooks';
import { useQueue } from '../src/features/offline/useQueue';
import { formatVND } from '../src/lib/money';
import { formatDayLong, monthStart, vnDay } from '../src/lib/time';
import { colors, font, radius, space } from '../src/theme/tokens';
import { ENV } from '../src/lib/env';
import { vi } from '../src/i18n/vi';

/**
 * 2.1 Trang chính: một nút lớn "Thu tiền" ở đáy + các ô việc có chữ (sổ, báo cáo, sổ nợ, chi tiêu, thuế, hỗ trợ).
 * Báo cáo, Thuế, Cài đặt nằm sau mã PIN chủ quán. Cài đặt và Thoát là nút biểu tượng ở góc trên;
 * "Thoát" hỏi lại rồi đóng app (không đăng xuất — đăng xuất ở cuối Cài đặt).
 */
export default function TrangChinh() {
  const businessId = useBusinessId();
  const name = useSession((s) => s.business?.business_name ?? '');
  const today = vnDay();
  const { totals } = useDayTotals(businessId, today);
  const canReview = useCanReview();
  const review = useReview(businessId, canReview);
  const account = useMainAccount(businessId);
  // Bản lưu trên máy: đơn chuyển khoản xác nhận tay trong 7 ngày chưa đối chiếu với app ngân hàng (chỉ chủ / quản lý)
  const recon = useUnreconciledCount(businessId, canReview);
  const queue = useQueue((s) => s.items);
  const stuck = queue.filter((q) => q.status === 'STUCK').length;
  const debtors = useDebtors(businessId);
  const expenses = useExpenses(businessId, monthStart(today), today);
  const owed = (debtors.data ?? []).reduce((s, d) => s + Math.max(d.balance, 0), 0);
  const spent = (expenses.data ?? []).reduce((s, e) => s + e.amount, 0);
  // Hàng sắp hết hạn / sắp hết hàng hiện ngay trên ô "Hàng hóa"; còn lô sắp hết hạn thì nhắc 8 giờ sáng mỗi ngày
  // Gói Pro: máy chính làm máy chủ quán (bật khi còn hạn và đã có máy nhân viên)
  const staff = isStaffDevice();
  const plan = usePlan(staff ? '' : businessId);
  useEffect(() => {
    // Máy chủ quán không được làm hỏng trang chính
    try {
      if (ENV.demo && !staff && plan.data && businessId) syncHost({ businessId, name }, plan.data);
    } catch (e) {
      console.warn('[lan] syncHost', e);
    }
  }, [plan.data, businessId, name, staff]);
  // Pro mua qua App Store / Google Play: mỗi lần mở trang chính hỏi lại cửa hàng (gia hạn, hủy) rồi cập nhật gói
  const refetchPlan = plan.refetch;
  useEffect(() => {
    if (staff || !businessId || !storeBillingEnabled) return;
    void refreshStoreEntitlement(businessId).then(() => refetchPlan());
  }, [businessId, staff, refetchPlan]);
  const expiring = useExpiringLots(businessId);
  const products = useProducts(businessId);
  const expCount = expiring.data?.length ?? 0;
  const lowCount = (products.data ?? []).filter(isLowStock).length;
  useEffect(() => {
    if (expiring.data) void syncExpiryReminder(expiring.data.length);
  }, [expiring.data]);
  // Lưu trên máy: nhắc sao lưu khi chưa từng sao lưu (-1) hoặc đã quá 7 ngày; null = không nhắc
  const skipped = ENV.demo ? storageHealth().skipped : 0;
  const lastBackup = ENV.localOnly ? lastBackupAt() : null;
  const backupAge = lastBackup ? Math.floor((Date.now() - Date.parse(lastBackup)) / 86_400_000) : -1;
  const backupDays = !ENV.localOnly ? null : backupAge < 0 ? -1 : backupAge >= 7 ? backupAge : null;
  const [askExit, setAskExit] = useState(false);
  // Thoát = đóng app, vẫn giữ đăng nhập (đăng xuất nằm cuối Cài đặt). iOS không cho app tự đóng nên không hiện nút.
  const canExit = Platform.OS === 'android';
  const exit = () => {
    setAskExit(false);
    BackHandler.exitApp();
  };

  return (
    <Screen
      maxWidth={640}
      footer={
        <View>
          <Button big label={vi.main.collect} onPress={() => router.push('/thu-tien')} style={{ minHeight: 88 }} />
          {/* Bản miễn phí: banner cố định sát đáy màn hình, dưới nút Thu tiền (không cuộn theo nội dung);
              gói Pro và máy nhân viên không có quảng cáo */}
          <AdBanner hidden={staff || !plan.status || plan.status.active} />
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Txt variant="title">{name}</Txt>
          <Txt tone="secondary">{formatDayLong(today)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <IconButton name="settings" label={vi.main.settings} testID="main-settings" onPress={() => openOwnerScreen('/cai-dat')} />
          {canExit ? <IconButton name="exit" label={vi.main.exit} testID="main-exit" onPress={() => setAskExit(true)} /> : null}
        </View>
      </View>

      <OfflineBanner queued={queue.length} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${vi.main.todayCollected} ${formatVND(totals.total)}, ${vi.main.ordersTap(totals.count)}`}
        onPress={() => router.push('/so')}
      >
        <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
          <Txt tone="secondary" variant="bodyStrong">
            {vi.main.todayCollected}
          </Txt>
          <Amount value={formatVND(totals.total)} size={font.size.amount} />
          <Txt tone="primary" variant="bodyStrong">
            {vi.main.ordersTap(totals.count)}
          </Txt>
          {totals.queuedCount > 0 ? (
            <Txt tone="warn" variant="small">
              {vi.main.pendingQueue(totals.queuedCount)}
            </Txt>
          ) : null}
        </Card>
      </Pressable>

      {stuck > 0 ? (
        <Card tone="danger">
          <Txt tone="danger" variant="bodyStrong">
            {vi.offline.stuck(stuck)}
          </Txt>
        </Card>
      ) : null}

      {recon.data ? (
        <Pressable accessibilityRole="button" accessibilityLabel={vi.local.reconMain(recon.data)} onPress={() => openOwnerScreen('/doi-soat')}>
          <Card tone="warn" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt tone="warn" variant="bodyStrong" style={{ flex: 1 }}>
              {vi.local.reconMain(recon.data)}
            </Txt>
            <Txt variant="heading" tone="warn">
              ›
            </Txt>
          </Card>
        </Pressable>
      ) : null}

      {canReview && review.count > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel={vi.main.needReview(review.count)} onPress={() => openOwnerScreen('/xem-lai')}>
          <Card tone="warn" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt tone="warn" variant="bodyStrong" style={{ flex: 1 }}>
              {vi.main.needReview(review.count)}
            </Txt>
            <Txt variant="heading" tone="warn">
              ›
            </Txt>
          </Card>
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        <Tile label={vi.main.journal} onPress={() => router.push('/so')} />
        <Tile label={vi.main.reports} onPress={() => openOwnerScreen('/bao-cao')} />
        <Tile label={vi.main.debts} sub={owed > 0 ? vi.debts.owes(formatVND(owed)) : undefined} onPress={() => router.push('/so-no')} />
        <Tile
          label={vi.main.products}
          sub={expCount > 0 ? vi.catalog.expiringTile(expCount) : lowCount > 0 ? vi.catalog.lowTile(lowCount) : undefined}
          subTone="warn"
          testID="tile-products"
          onPress={() => router.push({ pathname: '/hang-hoa', params: expCount > 0 ? { filter: 'EXPIRY' } : lowCount > 0 ? { filter: 'LOW' } : {} })}
        />
        <Tile label={vi.main.expenses} sub={spent > 0 ? `${vi.expenses.thisMonth}: ${formatVND(spent)}` : undefined} onPress={() => router.push('/chi-tieu')} />
        <Tile label={vi.main.more} sub={vi.main.moreSub} onPress={() => router.push('/viec-khac')} />
      </View>

      {account.isSuccess && !account.data ? (
        <Card tone="info">
          <Txt tone="primary" variant="bodyStrong">
            {vi.main.noAccount}
          </Txt>
        </Card>
      ) : null}

      {staff ? <StaffBanner /> : null}
      {skipped > 0 ? (
        <Card tone="danger">
          <Txt tone="danger" variant="bodyStrong">
            {vi.local.skippedRows(skipped)}
          </Txt>
        </Card>
      ) : null}
      {/* Bản dùng thử / nhắc sao lưu: để cuối trang để các ô việc nằm gọn trong màn hình đầu tiên */}
      <DemoBanner />
      {backupDays !== null ? (
        <Pressable accessibilityRole="button" onPress={() => openOwnerScreen('/sao-luu')}>
          <Card tone="warn">
            <Txt tone="warn" variant="bodyStrong">
              {backupDays < 0 ? vi.local.reminderNever : vi.local.reminderOld(backupDays)}
            </Txt>
          </Card>
        </Pressable>
      ) : null}
      <ConfirmSheet
        visible={askExit}
        title={vi.main.exitAsk}
        body={vi.main.exitBody}
        yes={vi.main.exitYes}
        no={vi.main.exitNo}
        onYes={exit}
        onNo={() => setAskExit(false)}
      />
    </Screen>
  );
}

/** Ô việc trên trang chính: chữ to, cả ô bấm được, cao ≥ 72dp; hai ô một hàng. */
function Tile({
  label, sub, subTone = 'secondary', onPress, testID,
}: { label: string; sub?: string; subTone?: 'secondary' | 'warn'; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: '46%',
        flexGrow: 1,
        minHeight: 76,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: colors.ink,
        backgroundColor: pressed ? colors.divider : colors.surface,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        justifyContent: 'center',
        alignItems: 'center',
      })}
    >
      <Txt variant="button" center>
        {label}
      </Txt>
      {sub ? (
        <Txt variant="small" tone={subTone} center numberOfLines={2}>
          {sub}
        </Txt>
      ) : null}
    </Pressable>
  );
}
