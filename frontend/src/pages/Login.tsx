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
    Container,
    IconButton,
    useColorMode,
    Flex,
} from '@chakra-ui/react'
import { SunIcon, MoonIcon } from '@chakra-ui/icons'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authAPI } from '../services/api'

const Login = () => {
    const [email, setEmail] = useState('')
    const [otp,setOtp]=useState('')
    const [password, setPassword] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const { colorMode, toggleColorMode } = useColorMode()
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
        <Box minH="100vh">
            <Flex p={4} justify="space-between" align="center">
                <Heading size="md" color="brand.500">🏥 HMS</Heading>
                <IconButton
                    aria-label="Toggle Theme"
                    icon={colorMode === 'light' ? <MoonIcon /> : <SunIcon />}
                    onClick={toggleColorMode}
                    variant="ghost"
                />
            </Flex>

            <Container maxW="container.sm" centerContent py={10}>
                <Box
                    p={8}
                    width="100%"
                    maxWidth="400px"
                    borderWidth={1}
                    borderRadius={8}
                    boxShadow="lg"
                    bg="white"
                    _dark={{ bg: 'gray.800', borderColor: 'gray.700' }}
                >
                    <VStack spacing={4} align="flex-start">
                        <Heading size="lg">Login to HMS</Heading>
                        <Text fontSize="sm" color="gray.600" _dark={{ color: 'gray.400' }}>
                            Enter your credentials to access the system
                        </Text>

                        <form onSubmit={handleLogin} style={{ width: '100%' }}>
                            <VStack spacing={4}>
                                <FormControl isRequired>
                                    <FormLabel>Email</FormLabel>
                                    <Input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="admin@hms.local"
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
<FormControl><FormLabel>Authenticator code (if enabled)</FormLabel><Input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6}/></FormControl>

                                <Button
                                    colorScheme="brand"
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
            </Container>
        </Box>
    )
}

export default Login
