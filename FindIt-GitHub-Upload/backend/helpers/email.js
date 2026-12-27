// Sends the optional verification code with the Resend service.
import { fail } from './validation.js';

export async function sendCode({ email, code }) {
    let response;
    try {
        response = await fetch('https://api.resend.com/emails', {
            method: 'POST', headers: {
                Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json'
            }, body: JSON.stringify({
                from: process.env.EMAIL_FROM, to: [
                    email
                ], subject: 'FindIt email verification', text: 'Your FindIt verification code is ' + code + '. It expires in 10 minutes. If you did not request it, ignore this message.'
            })
        });
    }
    catch {
    }
    if (!response?.ok)
        fail(502, 'Email could not be sent. Try again after one minute or contact the administrator.');
}
