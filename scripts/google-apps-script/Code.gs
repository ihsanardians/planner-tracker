/**
 * Planner Tracker — Personal Email Reminder (Google Apps Script + MailApp)
 *
 * KHUSUS PENGGUNAAN PRIBADI MVP.
 * Untuk SaaS multi-user di masa depan, ganti dengan backend scheduler + email provider resmi.
 *
 * Setup Script Properties (Project Settings -> Script Properties):
 *   - SUPABASE_URL              : https://<project-ref>.supabase.co
 *   - SUPABASE_SERVICE_ROLE_KEY : service_role key (JANGAN pernah ditaruh di frontend / git!)
 *   - REMINDER_USER_ID          : UUID user dari Supabase Auth -> Users
 *   - APP_URL                   : URL deployment Cloudflare Pages (opsional, untuk tautan di email)
 *
 * Trigger:
 *   Pasang Time-driven trigger (mis. Hourly atau Daily sekitar jam reminder user).
 *   Catatan: Trigger Google Apps Script tidak menjamin menit pengiriman yang presisi.
 */

function sendDailyPlannerReminder() {
  var props = PropertiesService.getScriptProperties();
  var supabaseUrl = (props.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
  var serviceKey = props.getProperty('SUPABASE_SERVICE_ROLE_KEY') || '';
  var userId = props.getProperty('REMINDER_USER_ID') || '';
  var appUrl = props.getProperty('APP_URL') || '';

  if (!supabaseUrl || !serviceKey || !userId) {
    throw new Error('Script Properties SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan REMINDER_USER_ID wajib diisi.');
  }

  // 1. Ambil user_settings
  var settingsRows = sbGet(
    supabaseUrl,
    serviceKey,
    'user_settings?user_id=eq.' + encodeURIComponent(userId) + '&select=timezone,reminder_enabled,reminder_time'
  );
  if (!settingsRows || settingsRows.length === 0) return;

  var settings = settingsRows[0];
  if (!settings.reminder_enabled) return;

  var tz = settings.timezone || 'Asia/Jakarta';
  var now = new Date();
  var todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var currentHHMM = Utilities.formatDate(now, tz, 'HH:mm');
  var targetHHMM = String(settings.reminder_time || '20:00').slice(0, 5);

  // Jangan kirim lebih awal dari jam reminder yang dikonfigurasi
  if (currentHHMM < targetHHMM) return;

  // 2. Cek apakah reminder hari ini sudah pernah diproses (sent)
  var existingLogs = sbGet(
    supabaseUrl,
    serviceKey,
    'reminder_logs?user_id=eq.' + encodeURIComponent(userId) +
      '&reminder_date=eq.' + encodeURIComponent(todayStr) +
      '&select=status'
  );
  if (existingLogs && existingLogs.length > 0 && existingLogs[0].status === 'sent') {
    return;
  }

  // 3. Cek jadwal hari aktif (ISO weekday: 1=Mon ... 7=Sun)
  var isoWeekday = Number(Utilities.formatDate(now, tz, 'u'));
  var historyRows = sbGet(
    supabaseUrl,
    serviceKey,
    'user_schedule_history?user_id=eq.' + encodeURIComponent(userId) +
      '&effective_from=lte.' + encodeURIComponent(todayStr) +
      '&order=effective_from.desc&limit=1&select=active_weekdays'
  );
  var activeWeekdays =
    historyRows && historyRows.length > 0 && Array.isArray(historyRows[0].active_weekdays)
      ? historyRows[0].active_weekdays
      : [1, 2, 3, 4, 5];

  if (activeWeekdays.indexOf(isoWeekday) === -1) {
    upsertReminderLog(supabaseUrl, serviceKey, userId, todayStr, 'skipped', null, 'Rest day');
    return;
  }

  // 4. Cek apakah ada plan aktif eligible pada tanggal hari ini
  var plans = sbGet(
    supabaseUrl,
    serviceKey,
    'plans?user_id=eq.' + encodeURIComponent(userId) +
      '&status=eq.active' +
      '&start_date=lte.' + encodeURIComponent(todayStr) +
      '&end_date=gte.' + encodeURIComponent(todayStr) +
      '&select=id,title'
  );
  if (!plans || plans.length === 0) {
    upsertReminderLog(supabaseUrl, serviceKey, userId, todayStr, 'skipped', null, 'No eligible active plan');
    return;
  }

  // 5. Cek apakah sudah ada aktivitas qualifying hari ini (counts_for_streak = true)
  var activities = sbGet(
    supabaseUrl,
    serviceKey,
    'activities?user_id=eq.' + encodeURIComponent(userId) +
      '&activity_date=eq.' + encodeURIComponent(todayStr) +
      '&counts_for_streak=eq.true&select=id&limit=1'
  );
  if (activities && activities.length > 0) {
    upsertReminderLog(supabaseUrl, serviceKey, userId, todayStr, 'skipped', null, 'Activity already logged');
    return;
  }

  // 6. Ambil email tujuan dari Supabase Auth Admin API
  var userResp = UrlFetchApp.fetch(supabaseUrl + '/auth/v1/admin/users/' + encodeURIComponent(userId), {
    method: 'get',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
    },
    muteHttpExceptions: true,
  });

  if (userResp.getResponseCode() >= 300) {
    upsertReminderLog(
      supabaseUrl,
      serviceKey,
      userId,
      todayStr,
      'failed',
      null,
      'Gagal membaca user auth: HTTP ' + userResp.getResponseCode()
    );
    return;
  }

  var authUser = JSON.parse(userResp.getContentText());
  var recipientEmail = authUser.email;
  if (!recipientEmail) {
    upsertReminderLog(supabaseUrl, serviceKey, userId, todayStr, 'failed', null, 'User tidak memiliki email');
    return;
  }

  // 7. Kirim email via MailApp
  try {
    var planList = plans.map(function (p) { return '- ' + p.title; }).join('\n');
    var body =
      'Halo,\n\n' +
      'Hari ini (' + todayStr + ') adalah hari aktif pada Planner Tracker, dan belum ada aktivitas yang terhubung ke plan aktif Anda.\n\n' +
      'Plan aktif hari ini:\n' + planList + '\n\n' +
      'Luangkan beberapa menit untuk mencatat satu progres kecil agar streak Anda tetap terjaga.' +
      (appUrl ? '\n\nBuka Planner Tracker: ' + appUrl : '') +
      '\n\n— Planner Tracker';

    MailApp.sendEmail({
      to: recipientEmail,
      subject: '[Planner Tracker] Pengingat Aktivitas Harian (' + todayStr + ')',
      body: body,
    });

    upsertReminderLog(
      supabaseUrl,
      serviceKey,
      userId,
      todayStr,
      'sent',
      new Date().toISOString(),
      null
    );
  } catch (err) {
    upsertReminderLog(
      supabaseUrl,
      serviceKey,
      userId,
      todayStr,
      'failed',
      null,
      String(err && err.message ? err.message : err)
    );
  }
}

function sbGet(supabaseUrl, serviceKey, path) {
  var resp = UrlFetchApp.fetch(supabaseUrl + '/rest/v1/' + path, {
    method: 'get',
    headers: {
      apikey: serviceKey,
      Authorization: 'Bearer ' + serviceKey,
      Accept: 'application/json',
    },
    muteHttpExceptions: true,
  });
  if (resp.getResponseCode() >= 300) {
    throw new Error('Supabase GET error (' + path + '): ' + resp.getContentText());
  }
  return JSON.parse(resp.getContentText());
}

function upsertReminderLog(supabaseUrl, serviceKey, userId, reminderDate, status, sentAt, errorMessage) {
  var payload = {
    user_id: userId,
    reminder_date: reminderDate,
    status: status,
    sent_at: sentAt,
    error_message: errorMessage,
  };

  UrlFetchApp.fetch(
    supabaseUrl + '/rest/v1/reminder_logs?on_conflict=user_id,reminder_date',
    {
      method: 'post',
      contentType: 'application/json',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        Prefer: 'resolution=merge-duplicates',
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    }
  );
}
