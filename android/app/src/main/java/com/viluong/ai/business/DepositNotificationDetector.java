package com.viluong.ai.business;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Deterministic, offline parser for incoming deposit/transfer notifications. */
public final class DepositNotificationDetector {
    private static final Pattern MONEY_TOKEN = Pattern.compile(
        "(?<![\\w])([+-]?)\\s*(\\d{1,3}(?:[.,\\s]\\d{3})+|\\d+(?:[.,]\\d+)?)\\s*(vnd|vnđ|đồng|dong|triệu|trieu|tr|củ|cu|nghìn|nghin|ngàn|ngan|k)?(?![a-z0-9_])",
        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern ACCOUNT_SPAN = Pattern.compile(
        "(?:số\\s*tài\\s*khoản|so\\s*tai\\s*khoan|\\bstk\\b|\\btk\\b|tài\\s*khoản|tai\\s*khoan|account(?:\\s*no)?)\\s*[:：#-]?\\s*\\d{5,24}",
        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern AMOUNT_CONTEXT = Pattern.compile(
        "(coc|dat coc|chuyen coc|nhan coc|\\bck\\b|chuyen khoan|nhan tien|da nhan|bao co|ghi co|tien vao|cong tien|credit|incoming|received)",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern EXPLICIT_DEPOSIT = Pattern.compile(
        "(coc|dat coc|tien coc|chuyen coc|nhan coc|gui coc)", Pattern.CASE_INSENSITIVE
    );
    private static final Pattern INCOMING_SIGNAL = Pattern.compile(
        "(nhan tien|da nhan|bao co|ghi co|tien vao|chuyen khoan thanh cong|incoming|received|credit|\\+\\s*\\d)",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern OUTGOING_SIGNAL = Pattern.compile(
        "(rut tien|rut atm|tru tien|ghi no|chuyen di|da gui|phi dich vu|hoan tien|hoan coc|tra lai coc|refund|withdraw|debit|payment sent)",
        Pattern.CASE_INSENSITIVE
    );

    private DepositNotificationDetector() { }

    public static final class Result {
        public final long amount;
        public final boolean explicitDepositKeyword;
        public final boolean incomingSignal;
        public final String normalizedText;

        Result(long amount, boolean explicitDepositKeyword, boolean incomingSignal, String normalizedText) {
            this.amount = amount;
            this.explicitDepositKeyword = explicitDepositKeyword;
            this.incomingSignal = incomingSignal;
            this.normalizedText = normalizedText;
        }
    }

    public static String normalize(String value) {
        String raw = value == null ? "" : value;
        String normalized = Normalizer.normalize(raw, Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "")
            .replace('đ', 'd').replace('Đ', 'd')
            .toLowerCase(Locale.ROOT)
            .replaceAll("\\s+", " ")
            .trim();
        return normalized;
    }

    private static boolean isSupportedSource(String packageName, String appName) {
        String source = normalize((packageName == null ? "" : packageName) + " " + (appName == null ? "" : appName));
        return source.contains("zalo") || source.contains("messenger") || source.contains("facebook.orca")
            || source.contains("sms") || source.contains("message") || source.contains("acb")
            || source.contains("vietcombank") || source.contains("vietinbank") || source.contains("bidv")
            || source.contains("techcombank") || source.contains("mbbank") || source.contains("mbmobile")
            || source.contains("tpbank") || source.contains("vpbank") || source.contains("agribank")
            || source.contains("sacombank") || source.contains("myvib") || source.contains("vib")
            || source.contains("hdbank") || source.contains("seabank") || source.contains("ocb")
            || source.contains("msb") || source.contains("shb") || source.contains("momo")
            || source.contains("zalopay") || source.contains("viettelpay") || source.contains("bank");
    }

    private static long parseAmount(String text) {
        String safe = ACCOUNT_SPAN.matcher(text == null ? "" : text).replaceAll(" ");
        Matcher matcher = MONEY_TOKEN.matcher(safe);
        long bestAmount = 0L;
        int bestScore = -1;
        while (matcher.find()) {
            String sign = matcher.group(1);
            if ("-".equals(sign)) continue;
            String number = matcher.group(2).replaceAll("\\s", "");
            String unit = normalize(matcher.group(3));
            double value;
            boolean grouped = number.matches("\\d{1,3}(?:[.,]\\d{3})+");
            String decimal = grouped ? number.replaceAll("[.,]", "") : number.replace(',', '.');
            try { value = Double.parseDouble(decimal); } catch (Exception ignored) { continue; }
            if (unit.equals("trieu") || unit.equals("tr") || unit.equals("cu")) value *= 1_000_000d;
            else if (unit.equals("nghin") || unit.equals("ngan") || unit.equals("k")) value *= 1_000d;
            if (!Double.isFinite(value) || value < 10_000d || value > 1_000_000_000_000d) continue;

            int tokenStart = matcher.start();
            String prefix = normalize(safe.substring(Math.max(0, tokenStart - 44), tokenStart));
            if (prefix.matches(".*(so du|balance|so du kha dung|so du moi|\\bsd)\\s*[:=：-]?\\s*$")) continue;
            boolean hasContext = prefix.matches(".*(so tien|nhan tien|da nhan|ghi co|bao co|tien vao|chuyen khoan|chuyen tien|dat coc|tien coc|coc may|\\bck\\b|credit|incoming|received)[^.!?]*$");
            int score = ("+".equals(sign) ? 8 : 0) + (!unit.isEmpty() ? 3 : 0) + (hasContext ? 2 : 0);
            if (score > bestScore) {
                bestScore = score;
                bestAmount = Math.round(value);
            }
        }
        return bestAmount;
    }

    public static Result detect(String packageName, String appName, String sender, String message) {
        String raw = ((sender == null ? "" : sender) + " " + (message == null ? "" : message)).trim();
        String normalized = normalize(raw);
        if (normalized.length() < 4 || !isSupportedSource(packageName, appName)) return null;
        boolean explicit = EXPLICIT_DEPOSIT.matcher(normalized).find();
        boolean incoming = INCOMING_SIGNAL.matcher(normalized).find();
        boolean transferKeyword = AMOUNT_CONTEXT.matcher(normalized).find();
        if (normalized.matches(".*\\b(hoan tien|hoan coc|tra lai coc|refund)\\b.*")) return null;
        if (OUTGOING_SIGNAL.matcher(normalized).find() && !explicit && !incoming) return null;
        // Parse the notification body first: sender/title commonly contains the generic
        // phrase "Biến động số dư", which must not make the body amount look like a balance.
        long amount = parseAmount(message == null ? "" : message);
        if (amount <= 0) amount = parseAmount(sender == null ? "" : sender);
        if (amount <= 0) return null;
        // Deposit words are accepted on bank/chat channels. Generic CK/receipt language
        // needs an incoming or transfer signal so an unrelated amount is not promoted.
        if (!explicit && !(incoming || transferKeyword)) return null;
        if (!explicit && normalized.matches(".*(^|\\s)-\\s*\\d.*")) return null;
        return new Result(amount, explicit, incoming, normalized);
    }

    public static String formatSpeechAmount(long amount) {
        if (amount >= 1_000_000L) {
            long millions = amount / 1_000_000L;
            long remainder = amount % 1_000_000L;
            if (remainder >= 100_000L) return millions + " triệu " + (remainder / 100_000L) + " trăm nghìn đồng";
            if (remainder >= 1_000L) return millions + " triệu " + (remainder / 1_000L) + " nghìn đồng";
            return millions + " triệu đồng";
        }
        if (amount >= 1_000L) return (amount / 1_000L) + " nghìn đồng";
        return amount + " đồng";
    }
}
