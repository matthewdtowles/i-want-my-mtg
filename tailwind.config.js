/** @type {import('tailwindcss').Config} */
module.exports = {
    future: { hoverOnlyWhenSupported: true },
    darkMode: 'class',
    content: [
        './src/**/*.{html,ts,js,hbs}',
    ],
    theme: {
        extend: {
            borderRadius: {
                'card-lg': '2.0rem',
                'card-md': '1.5rem',
                'card-sm': '0.66rem',
            },
            /*
             * Neon Pink synthwave palette. Every scale keeps the luminance of the
             * step it replaced, so text/background pairs keep their contrast;
             * only the hues moved. Roles: hotpink = primary action, teal (now an
             * electric cyan) = secondary accent, purple = violet tertiary,
             * midnight = dark-theme surfaces, gray = lavender-tinted neutrals.
             */
            colors: {
                midnight: {
                    950: '#0d0221',
                    900: '#150734',
                    800: '#1c0b3a',
                    700: '#261447',
                    600: '#3a1f6b',
                    500: '#4a2a85',
                },
                teal: {
                    900: '#044e57',
                    800: '#04606a',
                    700: '#067a86',
                    600: '#0798a8',
                    500: '#09c7dd',
                    400: '#0adcf4',
                    300: '#6aeaf9',
                    200: '#a6f3fb',
                    100: '#d5f9fd',
                    50: '#effdfe',
                },
                purple: {
                    950: '#310756',
                    900: '#4c0b86',
                    800: '#5e0da5',
                    700: '#7511ce',
                    600: '#9026ed',
                    500: '#a957f1',
                    400: '#c389f5',
                    300: '#d9b5f9',
                    200: '#e9d4fc',
                    100: '#f5ebfd',
                    50: '#faf5fe',
                },
                amber: {
                    900: '#78350f',
                    800: '#92400e',
                    700: '#b45309',
                    600: '#d97706',
                    500: '#f59e0b',
                    400: '#fbbf24',
                    300: '#fcd34d',
                    200: '#fde68a',
                    100: '#fef3c7',
                    50: '#fffbeb',
                },
                hotpink: {
                    900: '#61001d',
                    800: '#94002c',
                    700: '#cc003d',
                    600: '#ea0046',
                    500: '#ff2a6d',
                    400: '#ff6996',
                    300: '#ff9cba',
                    200: '#ffc8d8',
                    100: '#ffe4ec',
                    50: '#fff2f6',
                },
                gray: {
                    950: '#080609',
                    900: '#1b171f',
                    800: '#2c2634',
                    700: '#463c53',
                    600: '#5c4e6c',
                    500: '#7c6a92',
                    400: '#aa9db8',
                    300: '#d8d3df',
                    200: '#e9e5ed',
                    100: '#f6f3f9',
                    50: '#fbfafc',
                },
                white: '#ffffff',
            },
            boxShadow: {
                'glow-teal': '0 0 15px 2px rgba(9, 199, 221, 0.4)',
                'glow-purple': '0 0 15px 2px rgba(169, 87, 241, 0.4)',
                'glow-pink': '0 0 15px 2px rgba(255, 42, 109, 0.45)',
            },
            fontFamily: {
                display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
                body: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
            },
        },
    },
    plugins: [
        require('@tailwindcss/typography'),
        require('@tailwindcss/forms'),
    ],
}
