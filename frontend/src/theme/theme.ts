import { extendTheme, type ThemeConfig } from '@chakra-ui/react'

const config: ThemeConfig = {
  initialColorMode: 'light',
  useSystemColorMode: false,
}

const theme = extendTheme(
  { config },
  {
    colors: {
      brand: {
        50: '#f0f9ff',
        100: '#e0f2fe',
        200: '#bae6fd',
        300: '#7dd3fc',
        400: '#38bdf8',
        500: '#0ea5e9',
        600: '#0284c7',
        700: '#0369a1',
        800: '#075985',
        900: '#0c2d6b',
      },
    },
    fonts: {
      body: `'Segoe UI', 'Helvetica Neue', system-ui, sans-serif`,
      heading: `'Segoe UI', 'Helvetica Neue', system-ui, sans-serif`,
    },
    styles: {
      global: (props: any) => ({
        body: {
          bg: props.colorMode === 'dark' ? 'gray.900' : 'gray.50',
          color: props.colorMode === 'dark' ? 'whiteAlpha.900' : 'gray.800',
        },
      }),
    },
  }
)

export default theme
