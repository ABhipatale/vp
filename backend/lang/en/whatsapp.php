<?php

// WhatsApp wage message. Placeholders: :name :company :from :to :days :rate :earned :overtime :advance :other :net :paid :balance :advance_left
return [
    'greeting' => 'Hello :name 🙏',
    'intro' => 'Your wages summary from *:from* to *:to* (:company):',
    'days' => '• Days worked: :days × ₹:rate per day',
    'overtime' => '• Overtime: ₹:overtime',
    'earned' => '• Total earned: ₹:earned',
    'advance' => '• Advance deducted: −₹:advance',
    'other' => '• Other deductions: −₹:other',
    'net' => '*Amount in hand: ₹:net*',
    'paid' => '• Already paid: ₹:paid',
    'balance' => '• Balance to be paid: ₹:balance',
    'advance_left' => 'Your remaining advance balance: ₹:advance_left',
    'thanks' => 'Thank you. — :company',
    'preview_note' => 'Draft figures as on :date',
];
