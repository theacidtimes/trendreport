-- LISTENING — FOTOS DA ENTREGA
--
-- A leitura leva fotos (capa e capitulos) subidas pela planner, sempre com
-- credito. O link publico nao tem login, entao o bucket e publico: quem tiver o
-- endereco do arquivo ve a imagem. Nao subir material confidencial aqui.

alter table public.listening_projeto
  add column if not exists fotos jsonb not null default '[]'::jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listening-fotos', 'listening-fotos', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "listening-fotos tenant read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'listening-fotos'
    and ((storage.foldername(name))[1] = (select public.jwt_tenant_id())::text or (select public.is_acid_admin()))
  );

create policy "listening-fotos tenant insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listening-fotos'
    and ((storage.foldername(name))[1] = (select public.jwt_tenant_id())::text or (select public.is_acid_admin()))
  );

create policy "listening-fotos tenant delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'listening-fotos'
    and ((storage.foldername(name))[1] = (select public.jwt_tenant_id())::text or (select public.is_acid_admin()))
  );

-- a rpc publica passa a devolver tambem as fotos (muda o retorno: recria)
drop function public.leitura_publica(text);
create function public.leitura_publica(p_slug text)
returns table (titulo text, marca text, conteudo jsonb, fotos jsonb, publicada_em timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.titulo, m.nome, l.conteudo, p.fotos, l.publicada_em
    from public.listening_leitura l
    join public.listening_projeto p on p.id = l.projeto_id
    join public.marcas m on m.id = p.marca_id
   where l.slug = p_slug
     and l.status = 'pronta'
     and l.publicada_em is not null
$$;

revoke all on function public.leitura_publica(text) from public;
grant execute on function public.leitura_publica(text) to anon, authenticated;
