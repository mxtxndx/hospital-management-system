import api from '../services/api'
import React from 'react'
import {
    Box,
    Flex,
    HStack,
    IconButton,
    Button,
    useColorMode,
    useDisclosure,
    useColorModeValue,
    Text,
    VStack,
} from '@chakra-ui/react'
import { MoonIcon, SunIcon, HamburgerIcon, CloseIcon } from '@chakra-ui/icons'
import { Link as RouterLink, useNavigate } from 'react-router-dom'

interface LayoutProps {
    children: React.ReactNode
}

const Layout = ({ children }: LayoutProps) => {
    const { colorMode, toggleColorMode } = useColorMode()
    const { isOpen, onOpen, onClose } = useDisclosure()
    const navigate = useNavigate()

    const userJson = localStorage.getItem('user')
    const user = userJson ? JSON.parse(userJson) : null

    const handleLogout = async () => {
        await api.post('/dashboard/logout').catch(()=>undefined)
        localStorage.removeItem('access_token')
        localStorage.removeItem('user')
        navigate('/login')
    }

    return (
        <Box minH="100vh" bg={useColorModeValue('gray.50', 'gray.900')}>
            <Box
                bg={useColorModeValue('brand.600', 'brand.900')}
                px={4}
                color="white"
                boxShadow="md"
            >
                <Flex h={16} alignItems={'center'} justifyContent={'space-between'}>
                    <IconButton
                        size={'md'}
                        icon={isOpen ? <CloseIcon /> : <HamburgerIcon />}
                        aria-label={'Open Menu'}
                        display={{ md: 'none' }}
                        onClick={isOpen ? onClose : onOpen}
                        variant="ghost"
                        _hover={{ bg: 'brand.700' }}
                    />
                    <HStack spacing={8} alignItems={'center'}>
                        <Box fontWeight="bold" fontSize="xl">🏥 HMS</Box>
                        <HStack
                            as={'nav'}
                            spacing={4}
                            display={{ base: 'none', md: 'flex' }}
                        >
                            <NavLink to="/">Dashboard</NavLink>
                            <NavLink to="/patients">Patients</NavLink>
                            <NavLink to="/appointments">Appointments</NavLink>
                        </HStack>
                    </HStack>
                    <Flex alignItems={'center'}>
                        <IconButton
                            mr={4}
                            variant="ghost"
                            aria-label="Toggle Color Mode"
                            onClick={toggleColorMode}
                            icon={colorMode === 'light' ? <MoonIcon /> : <SunIcon />}
                            _hover={{ bg: 'brand.700' }}
                        />
                        {user ? (
                            <HStack spacing={4}>
                                <VStack spacing={0} align="flex-end" display={{ base: 'none', md: 'flex' }}>
                                    <Text fontSize="sm" fontWeight="bold">{user.name}</Text>
                                    <Text fontSize="xs">{user.role}</Text>
                                </VStack>
                                <Button
                                    onClick={handleLogout}
                                    size="sm"
                                    colorScheme="whiteAlpha"
                                    variant="outline"
                                >
                                    Logout
                                </Button>
                            </HStack>
                        ) : (
                            <Button
                                as={RouterLink}
                                to="/login"
                                size="sm"
                                colorScheme="whiteAlpha"
                                variant="outline"
                            >
                                Login
                            </Button>
                        )}
                    </Flex>
                </Flex>

                {isOpen ? (
                    <Box pb={4} display={{ md: 'none' }}>
                        <VStack as={'nav'} spacing={4}>
                            <NavLink to="/" onClick={onClose}>Dashboard</NavLink>
                            <NavLink to="/patients" onClick={onClose}>Patients</NavLink>
                            <NavLink to="/appointments" onClick={onClose}>Appointments</NavLink>
                        </VStack>
                    </Box>
                ) : null}
            </Box>

            <Box p={4}>
                {children}
            </Box>
        </Box>
    )
}

const NavLink = ({ children, to, onClick }: { children: string; to: string; onClick?: () => void }) => (
    <Box
        as={RouterLink}
        to={to}
        px={2}
        py={1}
        rounded={'md'}
        _hover={{
            textDecoration: 'none',
            bg: 'brand.700',
        }}
        onClick={onClick}
        fontWeight="medium"
    >
        {children}
    </Box>
)

export default Layout
