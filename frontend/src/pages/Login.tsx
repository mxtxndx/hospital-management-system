import { ThemeToggle, WardlineLogo } from '../components/Brand'
import {
    Box,
    Button,
    FormControl,
    FormLabel,
    Input,
    VStack,
    Heading,
    Text,
    useToast,

} from '@chakra-ui/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authAPI } from '../services/api'

const Login = () => {
    const [email, setEmail] = useState('')
    const [otp,setOtp]=useState('')
    const [password, setPassword] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const navigate = useNavigate()
    const toast = useToast()

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsLoading(true)

        try {
            const response = await authAPI.login(email, password,otp||undefined)
            const { access_token, user } = response.data

            localStorage.setItem('access_token', access_token)
            localStorage.setItem('user', JSON.stringify(user))

            toast({
                title: 'Login successful',
                status: 'success',
                duration: 3000,
                isClosable: true,
            })

            navigate('/')
        } catch (error: any) {
            toast({
                title: 'Login failed',
                description: error.response?.data?.message || 'Invalid credentials',
                status: 'error',
                duration: 3000,
                isClosable: true,
            })
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <main className="login">
            <ThemeToggle />
            <div className="login-frame wl-glass">
                <section className="identity">
                    <WardlineLogo />
                    <p>One patient,<br/>one record,<br/><em>every desk.</em></p>
                </section>
                <Box className="login-panel">
                    <VStack spacing={4} align="flex-start">
                        <Heading as="h1">Welcome back</Heading>
                        <Text>Sign in to your Wardline account.</Text>
                        <form onSubmit={handleLogin} style={{ width: '100%' }}>
                            <VStack spacing={4}>
                                <FormControl isRequired>
                                    <FormLabel>Email</FormLabel>
                                    <Input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@example.com"
                                    />
                                </FormControl>

                                <FormControl isRequired>
                                    <FormLabel>Password</FormLabel>
                                    <Input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="********"
                                    />
                                </FormControl>
                                <FormControl>
                                    <FormLabel>Authenticator code (if enabled)</FormLabel>
                                    <Input
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        value={otp}
                                        onChange={e => setOtp(e.target.value)}
                                        maxLength={6}
                                    />
                                </FormControl>

                                <Button
                                    className="primary"
                                    width="100%"
                                    type="submit"
                                    isLoading={isLoading}
                                >
                                    Login
                                </Button>
                            </VStack>
                        </form>
                    </VStack>
                </Box>
            </div>
        </main>
    )
}

export default Login
