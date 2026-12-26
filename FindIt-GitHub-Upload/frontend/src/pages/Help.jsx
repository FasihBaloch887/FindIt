// Public help page: common questions and support contact.
import React from 'react';
import { Card, Icon, WhatsAppIcon } from '../components/UI';
import { supportLink, useSupport } from '../support';

const questions = [
    ['Why is my account "awaiting verification"?', 'Anyone could type a university email, so an administrator checks your student ID first. Until then you can save drafts, but you cannot see or claim other students\' items.'],
    ['Can I create two accounts?', 'No. Each university email and student ID can have only one account. You can still sign in to that one account from your phone and your laptop at the same time.'],
    ['How do I claim an item?', 'Open the found item, select "This is mine", then describe a private detail that only the owner knows. The administrator compares it with the finder\'s private notes.'],
    ['How do the owner and the finder contact each other?', 'After approval both students choose a collection method. For direct collection both must agree to share their phone number, then the Call and WhatsApp buttons appear. Meet in a public place on campus.'],
    ['The other student did not confirm the handover. What now?', 'Contact the administrator. They can complete or cancel the collection after checking with both students.'],
    ['I forgot my password.', 'Use "Forgot password?" with the recovery code you saved at registration. If you lost the code, show your ID card to the administrator to get a new one.']
];
export function Help() {
    const support = useSupport(), whatsapp = supportLink(support);
    return <div className="help-grid">
        <Card>
            <h2>Common questions</h2>
            {questions.map(([question, answer]) => <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
            </details>)}
        </Card>
        <Card className="contact-card">
            <Icon name="help" size={30}/>
            <h2>Need more help?</h2>
            {whatsapp || support.email ? <>
                <p>Send your student ID and the report or claim number so we can help you faster.</p>
                {whatsapp && <a className="button whatsapp" href={whatsapp} target="_blank" rel="noreferrer"><WhatsAppIcon/>Chat on WhatsApp</a>}
                {support.email && <a className="button secondary" href={'mailto:' + support.email}>Send an email</a>}
            </> : <p>Visit the campus administrator with your student ID card and your report or claim number.</p>}
        </Card>
    </div>;
}
