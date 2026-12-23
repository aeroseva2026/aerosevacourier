(() => {
 const form=document.getElementById('trackForm'); if(!form)return;
 const result=document.getElementById('trackResult');
 form.addEventListener('submit',async e=>{e.preventDefault();const bill=document.getElementById('billNo').value.trim();if(!bill)return;
 result.className='result loading';result.textContent='Searching your bill number…';
 try{const r=await fetch(`${window.AERO_CONFIG?.apiBase||'/.netlify/functions/api'}?action=track&bill=${encodeURIComponent(bill)}`);const data=await r.json();
 if(!r.ok)throw new Error(data.error||'Unable to search right now.');
 if(!data.mapping){result.className='result empty';result.textContent='No courier mapping found for this bill number. Please check the number or contact Aero Seva.';return;}
 const m=data.mapping;result.className='result success';result.replaceChildren();
 const title=document.createElement('h3');title.textContent='Courier mapping found';result.append(title);
 const grid=document.createElement('div');grid.className='result-grid';
 [['Aero Seva Bill Number',m.bill_no],['Service Provider',m.carrier],['AWB / Tracking Number',m.awb]].forEach(([k,v])=>{const box=document.createElement('div');const label=document.createElement('small');label.textContent=k;const value=document.createElement('b');value.textContent=v;box.append(label,value);grid.append(box)});result.append(grid);
 const note=document.createElement('p');note.textContent='Live courier status is not displayed here yet. This page currently confirms the courier partner and AWB mapped by Aero Seva.';result.append(note);
 }catch(err){result.className='result error';result.textContent=err.message||'Something went wrong. Please try again.';}
 });
})();
