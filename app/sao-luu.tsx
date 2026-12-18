import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card } from '../src/components/Screen';
import { Txt } from '../src/components/Txt';
import { Button } from '../src/components/Button';
import { ConfirmSheet } from '../src/components/ConfirmSheet';
import { ErrorView } from '../src/components/States';
import { Field } from '../src/components/Choice';
import { useBusinessId, useSession } from '../src/features/session/store';
import { applyBackup, pickBackup, shareBackup, unlockPicked } from '../src/features/backup/api';
import { MIN_PASSWORD, type LockedBackup } from '../src/features/backup/crypto';
import { lastBackupAt } from '../src/lib/localStore';
import { queryClient } from '../src/lib/queryClient';
import { formatDateVN, formatTimeVN } from '../src/lib/time';
import { space } from '../src/theme/tokens';
import { vi } from '../src/i18n/vi';
import type { BackupFile } from '../src/lib/localEngine';

const when = (iso: string) => `${formatTimeVN(iso)} ${formatDateVN(iso)}`;

/**
 * Sao lưu và khôi phục (chế độ lưu trên máy). Mở từ Cài đặt (sau PIN chủ quán) hoặc từ bước tạo quán
 * khi cài trên máy mới (chưa có quán → chỉ hiện phần khôi phục).
 */
export default function SaoLuu() {
  const businessId = useBusinessId();
  const hasShop = !!useSession((s) => s.business?.id);
  const [last, setLast] = useState(() => lastBackupAt());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [pw, setPw] = useState('');
  const [locked, setLocked] = useState<LockedBackup | null>(null);
  const [unlockPw, setUnlockPw] = useState('');
  const [unlockErr, setUnlockErr] = useState<string | null>(null);
  const pwShort = pw.length > 0 && pw.length < MIN_PASSWORD;

  const backup = async () => {
    if (pwShort) return;
    setMsg(null);
    setError(null);
    setBusy(true);
    try {
      // Nhường một nhịp để nút kịp hiện "đang làm" trước khi khóa file (tính khóa mất 1–3 giây)
      await new Promise((r) => setTimeout(r, 50));
      const shared = await shareBackup(businessId, pw);
      setLast(lastBackupAt());
      setMsg({ text: shared ? vi.local.backupDone : vi.local.restoreError, ok: shared });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    setMsg(null);
    setError(null);
    try {
      const f = await pickBackup();
      if (f?.kind === 'plain') setPending(f.file);
      else if (f?.kind === 'locked') {
        setLocked(f.header);
        setUnlockPw('');
        setUnlockErr(null);
      }
    } catch (e) {
      setMsg({ text: e instanceof Error && e.message === 'BAD_FILE' ? vi.local.restoreBad : vi.local.restoreError, ok: false });
    }
  };

  const unlock = async () => {
    if (!locked) return;
    setBusy(true);
    setUnlockErr(null);
    await new Promise((r) => setTimeout(r, 50));
    try {
      setPending(unlockPicked(locked, unlockPw));
      setLocked(null);
    } catch (e) {
      const bad = e instanceof Error && e.message === 'BAD_PASSWORD';
      setUnlockErr(bad ? vi.local.lockedWrong : vi.local.restoreBad);
    } finally {
      setBusy(false);
    }
  };

  const restore = () => {
    if (!pending) return;
    try {
      applyBackup(pending);
      setPending(null);
      queryClient.clear();
      // Cổng vào đọc lại quán của người đang đăng nhập (máy mới: hỏi đặt mã PIN chủ quán)
      router.replace('/');
    } catch (e) {
      setPending(null);
      setError(e);
    }
  };

  return (
    <Screen back={hasShop ? { label: vi.settings.title, href: '/cai-dat' } : { label: vi.common.back }} maxWidth={640}>
      <Txt variant="heading">{vi.local.title}</Txt>
      <Txt tone="secondary">{vi.local.body}</Txt>

      {hasShop ? (
        <Card style={{ gap: space.md }}>
          <Txt variant="bodyStrong" tone={last ? 'success' : 'warn'}>
            {last ? vi.local.last(when(last)) : vi.local.lastNever}
          </Txt>
          <Txt tone="secondary">{vi.local.backupHint}</Txt>
          <Txt variant="small" tone="warn">
            {vi.local.backupPrivacy}
          </Txt>
          <Field
            label={vi.local.password}
            value={pw}
            onChangeText={setPw}
            secure
            maxLength={64}
            testID="backup-password"
            error={pwShort ? vi.local.passwordShort(MIN_PASSWORD) : null}
          />
          <Txt variant="small" tone="secondary">
            {vi.local.passwordHint}
          </Txt>
          <Button big label={vi.local.backupNow} onPress={() => void backup()} busy={busy} disabled={pwShort} />
        </Card>
      ) : null}

      {msg ? (
        <Card tone={msg.ok ? 'success' : 'warn'}>
          <Txt variant="bodyStrong" tone={msg.ok ? 'success' : 'warn'}>
            {msg.ok ? `✓ ${msg.text}` : msg.text}
          </Txt>
        </Card>
      ) : null}
      {error ? <ErrorView error={error} /> : null}

      <Card style={{ gap: space.md }}>
        <Txt variant="title">{vi.local.restoreTitle}</Txt>
        <Txt tone="secondary">{vi.local.restoreBody}</Txt>
        <Button kind={hasShop ? 'secondary' : 'primary'} big={!hasShop} label={vi.local.restorePick} onPress={() => void pick()} />
        {locked ? (
          <View style={{ gap: space.md }}>
            <Txt variant="bodyStrong">{vi.local.lockedTitle(locked.business_name)}</Txt>
            <Field label={vi.local.lockedPassword} value={unlockPw} onChangeText={setUnlockPw} secure maxLength={64} testID="restore-password" error={unlockErr} />
            <Button label={vi.local.lockedOpen} onPress={() => void unlock()} busy={busy} disabled={unlockPw.length === 0} />
          </View>
        ) : null}
      </Card>

      <ConfirmSheet
        visible={!!pending}
        title={pending ? vi.local.restoreAsk(pending.business_name) : ''}
        body={pending ? vi.local.restoreAskBody(when(pending.created_at), pending.orders) : ''}
        yes={vi.local.restoreYes}
        no={vi.common.back}
        danger={hasShop}
        onYes={restore}
        onNo={() => setPending(null)}
      />
    </Screen>
  );
}
