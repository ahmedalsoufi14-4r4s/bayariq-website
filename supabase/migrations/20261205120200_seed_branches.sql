-- The four branches, as in src/data/store.json on 5 Dec 2026 (written from that file, not by hand).
-- From here on the panel's branch settings change them; store.json stays the site's fallback.
-- "on conflict do nothing": running it again never overwrites what the panel saved.
insert into public.branches (
  id, order_code, name_ar, name_en, district_ar, district_en,
  active, delivers, delivery_off_message_ar,
  delivery_off_message_en,
  hours,
  opening_hours,
  zones,
  minimum_order, free_from
) values
  ('al-mahamid', 'MH', 'أسواق بيارق الخير الاقتصادية', 'Aswaq Bayariq Al Khair', 'المحاميد', 'Al Mahamid',
   true, true, 'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.',
   'Delivery is not available from this branch yet, and is coming soon. You can pick up your order at the branch or choose another branch for delivery.',
   '[{"days_ar":"كل أيام الأسبوع","days_en":"Every day","time_ar":"24 ساعة","time_en":"24 hours"}]'::jsonb,
   array['Mo-Su 00:00-23:59']::text[],
   '[{"maxKm":3,"fee":5,"time_ar":"5 إلى 10 دقائق تقريبًا","time_en":"about 5 to 10 minutes"},{"maxKm":5,"fee":10,"time_ar":"15 دقيقة تقريبًا","time_en":"about 15 minutes"}]'::jsonb,
   20, 200),
  ('kilo-14', 'K14', 'أسواق بيارق الخير الاقتصادية', 'Aswaq Bayariq Al Khair', 'كيلو 14', 'Kilo 14',
   true, true, 'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.',
   'Delivery is not available from this branch yet, and is coming soon. You can pick up your order at the branch or choose another branch for delivery.',
   '[{"days_ar":"من السبت إلى الخميس","days_en":"Saturday to Thursday","time_ar":"5:30 صباحًا – 2 صباحًا","time_en":"5:30 AM – 2 AM"},{"days_ar":"الجمعة","days_en":"Friday","time_ar":"1:30 ظهرًا – 2 صباحًا","time_en":"1:30 PM – 2 AM"}]'::jsonb,
   array['Sa-Su 05:30-02:00', 'Mo-Th 05:30-02:00', 'Fr 13:30-02:00']::text[],
   '[{"maxKm":3,"fee":5,"time_ar":"5 إلى 10 دقائق تقريبًا","time_en":"about 5 to 10 minutes"},{"maxKm":5,"fee":10,"time_ar":"15 دقيقة تقريبًا","time_en":"about 15 minutes"}]'::jsonb,
   20, 200),
  ('al-hamdaniyah', 'HD', 'أسواق بيارق الخير الاقتصادية', 'Aswaq Bayariq Al Khair', 'الحمدانية', 'Al Hamdaniyah',
   true, true, 'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.',
   'Delivery is not available from this branch yet, and is coming soon. You can pick up your order at the branch or choose another branch for delivery.',
   '[{"days_ar":"كل أيام الأسبوع","days_en":"Every day","time_ar":"24 ساعة","time_en":"24 hours"}]'::jsonb,
   array['Mo-Su 00:00-23:59']::text[],
   '[{"maxKm":3,"fee":5,"time_ar":"5 إلى 10 دقائق تقريبًا","time_en":"about 5 to 10 minutes"},{"maxKm":5,"fee":10,"time_ar":"15 دقيقة تقريبًا","time_en":"about 15 minutes"}]'::jsonb,
   20, 200),
  ('al-harazat', 'HZ', 'أسواق بيارق التوفيق التجارية', 'Aswaq Bayariq Al Tawfiq', 'الحرازات', 'Al Harazat',
   true, false, 'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.',
   'Delivery is not available from this branch yet, and is coming soon. You can pick up your order at the branch or choose another branch for delivery.',
   '[{"days_ar":"كل أيام الأسبوع","days_en":"Every day","time_ar":"24 ساعة","time_en":"24 hours"}]'::jsonb,
   array['Mo-Su 00:00-23:59']::text[],
   '[{"maxKm":3,"fee":5,"time_ar":"5 إلى 10 دقائق تقريبًا","time_en":"about 5 to 10 minutes"},{"maxKm":5,"fee":10,"time_ar":"15 دقيقة تقريبًا","time_en":"about 15 minutes"}]'::jsonb,
   20, 200)
on conflict (id) do nothing;
