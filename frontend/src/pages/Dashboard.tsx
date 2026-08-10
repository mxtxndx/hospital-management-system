import { useEffect, useState } from 'react'
import {
    Box,
    SimpleGrid,
    Stat,
    StatLabel,
    StatNumber,
    VStack,
    Heading,
    Text,
    Icon,
    HStack,
    Container,
    Spinner,
} from '@chakra-ui/react'
import { MdPeople, MdEvent, MdDescription, MdAttachMoney } from 'react-icons/md'
import { patientsAPI, appointmentsAPI, billingAPI } from '../services/api'

const Dashboard = () => {
    const [stats, setStats] = useState({
        patients: 0,
        appointments: 0,
        bills: 0,
        loading: true,
    })

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const [patients, appointments, bills] = await Promise.all([
                    patientsAPI.getAll(0, 1),
                    appointmentsAPI.getAll(),
                    billingAPI.getAll(),
                ])

                setStats({
                    patients: patients.data.length || 0,
                    appointments: appointments.data.length || 0,
                    bills: bills.data.length || 0,
                    loading: false,
                })
            } catch (error) {
                console.error('Failed to fetch dashboard stats', error)
                setStats((prev) => ({ ...prev, loading: false }))
            }
        }

        fetchStats()
    }, [])

    if (stats.loading) {
        return (
            <Container centerContent py={20}>
                <Spinner size="xl" color="brand.500" />
            </Container>
        )
    }

    return (
        <Container maxW="container.xl" py={8}>
            <VStack spacing={8} align="stretch">
                <Box>
                    <Heading size="lg" mb={2}>System Dashboard</Heading>
                    <Text color="gray.600" _dark={{ color: 'gray.400' }}>
                        Overview of hospital operations and system status
                    </Text>
                </Box>

                <SimpleGrid columns={{ base: 1, md: 2, lg: 4 }} spacing={6}>
                    <StatCard
                        label="Total Patients"
                        number={stats.patients}
                        icon={MdPeople}
                        color="blue.500"
                    />
                    <StatCard
                        label="Pending Appointments"
                        number={stats.appointments}
                        icon={MdEvent}
                        color="orange.500"
                    />
                    <StatCard
                        label="Medical Records"
                        number={0} // Placeholder for now
                        icon={MdDescription}
                        color="green.500"
                    />
                    <StatCard
                        label="Total Billing"
                        number={stats.bills}
                        icon={MdAttachMoney}
                        color="purple.500"
                    />
                </SimpleGrid>

                <Box
                    p={6}
                    bg="white"
                    _dark={{ bg: 'gray.800' }}
                    borderRadius="lg"
                    boxShadow="sm"
                >
                    <Heading size="md" mb={4}>Recent Activity</Heading>
                    <Text color="gray.500">Live activity feed coming soon...</Text>
                </Box>
            </VStack>
        </Container>
    )
}

interface StatCardProps {
    label: string
    number: number
    icon: any
    color: string
}

const StatCard = ({ label, number, icon, color }: StatCardProps) => (
    <Box
        p={5}
        bg="white"
        _dark={{ bg: 'gray.800' }}
        borderRadius="lg"
        boxShadow="md"
        borderLeft="4px solid"
        borderLeftColor={color}
    >
        <HStack spacing={4}>
            <Box p={3} bg={`${color}10`} borderRadius="full">
                <Icon as={icon} w={6} h={6} color={color} />
            </Box>
            <Stat>
                <StatLabel color="gray.500" fontWeight="medium">{label}</StatLabel>
                <StatNumber fontSize="2xl">{number}</StatNumber>
            </Stat>
        </HStack>
    </Box>
)

export default Dashboard
