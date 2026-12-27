const services=[
{icon:'▣',name:'Multicamera live production',desc:'Dynamic coverage from multiple camera angles, with live switching, scene composition and a coordinated program feed.',detail:'Ideal for stage performances, awards ceremonies and conferences.'},
{icon:'◉',name:'Event live streaming',desc:'Connect audiences beyond the venue with a planned live broadcast workflow and platform-ready output.',detail:'Streaming requirements, venue connectivity and destination platforms are reviewed during planning.'},
{icon:'●',name:'Event recording',desc:'Capture a program recording for your audience, archive or future distribution.',detail:'Separate camera and audio recordings can be planned when additional editing flexibility is needed.'},
{icon:'✦',name:'Video editing & motion graphics',desc:'Turn captured footage into polished highlights, full event edits, titles and branded motion graphics.',detail:'Adobe Premiere Pro and After Effects support the creative and delivery workflow.'},
{icon:'▤',name:'Portable broadcast studio',desc:'A compact, transportable production configuration designed to bring switching, playback and monitoring to your venue.',detail:'Equipment and crew configuration are tailored to the event.'},
{icon:'♫',name:'Audio & media playback',desc:'Coordinate event audio feeds, intros, sponsor clips and prerecorded program content.',detail:'Playback media and audio routing are prepared and tested before the event.'}
];
const concepts=[
{category:'cultural',label:'Cultural event concept',title:'A celebration in every frame',desc:'Multicamera stage coverage, performance titles, live program switching and a polished highlight reel.'},
{category:'corporate',label:'Corporate event concept',title:'A keynote beyond the room',desc:'Speaker coverage, presentation integration, remote audience streaming and session recordings.'},
{category:'editing',label:'Post-production concept',title:'From footage to finished story',desc:'Color correction, branded motion graphics, audio enhancement and social-ready highlight edits.'}
];
const serviceCard=(s,full)=>'<article class="service"><span class="symbol" aria-hidden="true">'+s.icon+'</span><h3>'+s.name+'</h3><p>'+s.desc+(full?' '+s.detail:'')+'</p><a href="#quote" data-service="'+s.name+'">Plan this service</a></article>';
const conceptCard=c=>'<article class="portfolio" data-category="'+c.category+'"><div class="portfolio-photo photo-'+c.category+'" role="img" aria-label="Illustrative '+c.label+' photograph"></div><div class="portfolio-content"><div class="category">'+c.label+'</div><h3>'+c.title+'</h3><p>'+c.desc+'</p></div></article>';
document.querySelector('#home-services').innerHTML=services.slice(0,3).map(s=>serviceCard(s,false)).join('');
document.querySelector('#all-services').innerHTML=services.map(s=>serviceCard(s,true)).join('');
for(const id of ['home-portfolio','all-portfolio'])document.getElementById(id).innerHTML=concepts.map(conceptCard).join('');
const menu=document.querySelector('.menu'),nav=document.querySelector('nav');
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',open);menu.textContent=open?'×':'☰'});
function route(){const key=location.hash.slice(1)||'home';const page=document.querySelector('[data-page="'+CSS.escape(key)+'"]');if(!page)return;document.querySelectorAll('.page').forEach(x=>x.hidden=x!==page);document.querySelectorAll('nav a').forEach(a=>{if(a.hash==='#'+key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.textContent='☰';document.title=key==='home'?'LivePod | Production Without Boundaries':key.charAt(0).toUpperCase()+key.slice(1)+' | LivePod';window.scrollTo(0,0)}
window.addEventListener('hashchange',route);route();
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.filter').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b?'true':'false')});document.querySelectorAll('#all-portfolio .portfolio').forEach(x=>x.hidden=b.dataset.filter!=='all'&&x.dataset.category!==b.dataset.filter)}));
const form = document.getElementById('quote-form');
const review = document.getElementById('review');
const summary = document.getElementById('summary');
const sendButton = document.getElementById('send-inquiry');
const status = document.getElementById('submission-status');
const formError = document.querySelector('.form-error');

let reviewText = '';
let inquiryData = null;
let widgetId = null;
let verificationToken = '';
let sending = false;
let submitted = false;

const serviceMap = {
    'Multicamera live production': 'Multicamera production',
    'Event live streaming': 'Live streaming',
    'Event recording': 'Event recording',
    'Video editing & motion graphics': 'Video editing',
    'Portable broadcast studio': 'Portable studio'
};

function removeVerification() {
    verificationToken = '';
    sendButton.disabled = true;

    if (widgetId !== null && window.turnstile) {
        window.turnstile.remove(widgetId);
        widgetId = null;
    }
}

function resetReview() {
    if (sending) return;

    review.hidden = true;
    inquiryData = null;
    submitted = false;
    formError.textContent = '';
    status.textContent = '';
    sendButton.textContent = 'Send Inquiry';

    removeVerification();
}

// Automatically select the requested service.
document.addEventListener('click', e => {
    const a = e.target.closest('[data-service]');

    if (a && !sending) {
        const match = serviceMap[a.dataset.service];

        form.querySelectorAll('[name=services]').forEach(c => {
            if (c.value === match) {
                c.checked = true;
                resetReview();
            }
        });
    }
});

// Invalidate the review when the customer edits the form.
form.addEventListener('input', resetReview);

// Review inquiry.
form.addEventListener('submit', e => {
    e.preventDefault();

    if (sending || submitted) return;

    const d = new FormData(form);
    const selected = d.getAll('services');

    if (!selected.length) {
        formError.textContent =
            'Please select at least one service.';

        form.querySelector('[name=services]').focus();
        return;
    }

    formError.textContent = '';
    status.textContent = '';
    removeVerification();

    inquiryData = {
        name: d.get('name'),
        email: d.get('email'),
        organization: d.get('organization'),
        phone: d.get('phone'),
        type: d.get('type'),
        date: d.get('date'),
        location: d.get('location'),
        services: selected,
        details: d.get('details')
    };

    const fields = [
        ['Name', 'name'],
        ['Email', 'email'],
        ['Organization', 'organization'],
        ['Phone', 'phone'],
        ['Event type', 'type'],
        ['Event date', 'date'],
        ['Location', 'location'],
        ['Details', 'details']
    ];

    reviewText =
        'LIVEPOD — EVENT INQUIRY\n\n' +
        fields.map(([title, key]) =>
            title + ': ' +
            (d.get(key) || 'Not specified')
        ).join('\n') +
        '\nServices: ' + selected.join(', ');

    summary.textContent = reviewText;
    review.hidden = false;

    review.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
    });

    if (!window.turnstile) {
        status.textContent =
            'Unable to load verification. Please refresh the page.';
        return;
    }

    const reviewedInquiry = inquiryData;

    window.turnstile.ready(() => {
        if (
            inquiryData !== reviewedInquiry ||
            review.hidden
        ) return;

        widgetId = window.turnstile.render(
            '#turnstile-container',
            {
                sitekey: '0x4AAAAAAHDdm5injrsDuZTz',
                action: 'livepod_inquiry',
                theme: 'auto',
                'response-field': false,

                callback: token => {
                    verificationToken = token;
                    sendButton.disabled = sending || submitted;
                },

                'expired-callback': () => {
                    verificationToken = '';
                    sendButton.disabled = true;
                },

                'error-callback': () => {
                    verificationToken = '';
                    sendButton.disabled = true;
                    status.textContent =
                        'Verification failed. Please try again.';
                }
            }
        );
    });
});

// Send inquiry to Azure Functions.
sendButton.addEventListener('click', async () => {
    if (sending || submitted || !inquiryData ||
        !verificationToken) return;

    sending = true;
    sendButton.disabled = true;
    sendButton.textContent = 'Sending...';
    status.textContent = 'Submitting your inquiry...';

    const controls = [...form.querySelectorAll(
        'input, select, textarea, button[type="submit"]'
    )].filter(control => !control.disabled);

    controls.forEach(control => control.disabled = true);

    try {
        const result = await fetch('/api/send-inquiry', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                ...inquiryData,
                turnstileToken: verificationToken
            })
        });

        const resultData = await result.json();

        if (!result.ok) {
            throw new Error(
                resultData.message ||
                'Unable to submit your inquiry.'
            );
        }

        submitted = true;

        status.textContent =
            'Thank you for contacting LivePod! ' +
            'Your inquiry has been accepted for processing. ' +
            'Our team will contact you soon.';

        sendButton.textContent = 'Inquiry Submitted';

        removeVerification();

    } catch (error) {
        status.textContent =
            'Submission could not be confirmed. ' +
            'Please contact quotes@thelivepod.com ' +
            'if you continue experiencing issues.';

        sendButton.textContent = 'Try Again';
        verificationToken = '';

        if (widgetId !== null && window.turnstile) {
            window.turnstile.reset(widgetId);
        }

    } finally {
        sending = false;
        controls.forEach(control => control.disabled = false);

        sendButton.disabled =
            submitted || !verificationToken;
    }
});

// Preserve the existing download functionality.
document.getElementById('download')
    .addEventListener('click', () => {
        const blob = new Blob(
            [reviewText],
            { type: 'text/plain' }
        );

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');

        a.href = url;
        a.download = 'LivePod-Event-Inquiry.txt';
        a.click();

        setTimeout(() => URL.revokeObjectURL(url), 500);
    });
