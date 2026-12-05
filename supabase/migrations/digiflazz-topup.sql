-- === Migrasi: Top Up Game via Digiflazz ===
-- Jalankan di Supabase SQL Editor.

alter table product_packages add column if not exists digiflazz_sku text;
alter table product_packages add column if not exists requires_customer_no boolean not null default false;
alter table product_packages add column if not exists customer_no_label text not null default 'User ID';
alter table product_packages add column if not exists customer_no_format text
  check (customer_no_format in ('generic', 'mobile_legends', 'free_fire'));

alter table order_items add column if not exists digiflazz_sku text;
alter table order_items add column if not exists customer_no text;
alter table order_items add column if not exists digiflazz_ref_id text;
alter table order_items add column if not exists digiflazz_status text;
alter table order_items add column if not exists digiflazz_sn text;
alter table order_items add column if not exists digiflazz_last_attempt_at timestamptz;

create index if not exists order_items_order_idx on order_items(order_id);
create index if not exists order_items_digiflazz_ref_idx on order_items(digiflazz_ref_id) where digiflazz_ref_id is not null;

-- Katalog dan transaksi diproses melalui server dengan service role.
alter table products enable row level security;
alter table product_packages enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
