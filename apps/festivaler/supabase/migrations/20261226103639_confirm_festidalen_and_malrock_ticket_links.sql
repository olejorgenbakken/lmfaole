
update public.festival_editions e
set date_status='confirmed', source_url='https://festidalen.ticketco.events/no/nb/e/festidalen_2027', checked_at=now()
from public.festivals f
where e.festival_id=f.id and f.slug='festidalen' and e.year=2027;

update public.festival_editions e
set ticket_url='https://www.ticketmaster.no/event/malrock-2027-festivalpass-billetter/916680516',
    ticket_status='on_sale', source_url='https://www.malrock.no/nyhende/mlrock-2027', checked_at=now()
from public.festivals f
where e.festival_id=f.id and f.slug='malrock' and e.year=2027;
