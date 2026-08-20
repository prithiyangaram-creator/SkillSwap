import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ArrowLeft, Clock, ShieldCheck } from 'lucide-react';
import { formatDuration } from '../lib/utils';

type Service = {
  id: string;
  title: string;
  description: string;
  price: number;
  duration_mins: number;
  image_url: string;
  users: { id: string; name: string; avatar_url: string; bio: string };
  categories: { name: string };
};

export default function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [sellerDisputes, setSellerDisputes] = useState<number>(0);

  useEffect(() => {
    const fetchService = async () => {
      try {
        const { data } = await supabase
          .from('services')
          .select(`
            id, title, description, price, duration_mins, image_url,
            users:seller_id(id, name, avatar_url, bio),
            categories:category_id(name)
          `)
          .eq('id', id)
          .single();
          
        if (data) {
          const typedData = data as unknown as Service;
          setService(typedData);
          if (typedData.users?.id) {
            const { data: disputeData } = await supabase.rpc('get_user_disputes', { target_user_id: typedData.users.id });
            if (typeof disputeData === 'number') setSellerDisputes(disputeData);
          }
        }
      } catch (err) {
        console.error("Error fetching service", err);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchService();
  }, [id]);

  if (loading) {
    return (
      <div className="flex-1 bg-background p-12 flex justify-center">
        <div className="w-full max-w-4xl animate-pulse">
          <div className="h-8 bg-muted rounded w-1/4 mb-8"></div>
          <div className="h-96 bg-muted rounded-2xl w-full mb-8"></div>
          <div className="h-12 bg-muted rounded w-3/4 mb-4"></div>
          <div className="h-6 bg-muted rounded w-1/2"></div>
        </div>
      </div>
    );
  }

  if (!service) {
    return (
      <div className="flex-1 bg-background p-12 text-center">
        <h2 className="text-3xl font-serif mb-4">Service not found</h2>
        <Link to="/browse" className="text-primary hover:underline">Return to browse</Link>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-background pb-24">
      <div className="max-w-5xl mx-auto px-6 py-8">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 animate-fade-in">
          {/* Main Content */}
          <div className="md:col-span-2">
            <h1 className="text-4xl md:text-5xl font-serif mb-4 leading-tight">{service.title}</h1>
            
            <div className="flex items-center gap-4 mb-8">
              <img src={service.users?.avatar_url || 'https://www.gravatar.com/avatar/?d=mp'} alt={service.users?.name || 'Unknown'} className="w-12 h-12 rounded-full object-cover" />
              <div>
                <p className="font-medium">{service.users?.name || 'Unknown Seller'}</p>
                <p className="text-sm text-muted-foreground">{service.categories?.name || 'Uncategorized'}</p>
              </div>
            </div>

            <div className="aspect-[16/9] rounded-2xl overflow-hidden mb-12 border border-border">
              <img src={service.image_url} alt={service.title} className="w-full h-full object-cover" />
            </div>

            <h2 className="text-2xl font-serif mb-4">About this service</h2>
            <div className="prose prose-lg text-muted-foreground">
              {service.description.split('\n').map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
            
            <hr className="my-12 border-border" />
            
            <h2 className="text-2xl font-serif mb-4">About the seller</h2>
            <div className="flex items-start gap-4">
              <img src={service.users?.avatar_url || 'https://www.gravatar.com/avatar/?d=mp'} alt={service.users?.name || 'Unknown'} className="w-16 h-16 rounded-full object-cover" />
              <div>
                <p className="font-medium text-lg flex items-center gap-2">
                  {service.users?.name || 'Unknown Seller'}
                  {sellerDisputes > 0 && (
                    <span className="inline-flex items-center gap-1 bg-orange-50 text-orange-700 text-xs px-2 py-0.5 rounded-full border border-orange-200">
                      ⚠️ {sellerDisputes} Disputed Swaps
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground mt-1">{service.users?.bio || 'No bio provided.'}</p>
              </div>
            </div>
          </div>

          {/* Checkout Sidebar */}
          <div className="md:col-span-1">
            <div className="sticky top-24 glass-panel p-8 rounded-2xl">
              <h3 className="text-3xl font-serif mb-2">${service.price}</h3>
              <p className="text-muted-foreground mb-6">Standard Package</p>
              
              <div className="flex items-center gap-3 text-sm font-medium mb-8 text-foreground/80">
                <Clock className="w-5 h-5 text-primary" />
                Delivery in {formatDuration(service.duration_mins)}
              </div>

              <Link 
                to={`/checkout/${service.id}`} 
                className="w-full flex justify-center items-center bg-foreground text-background py-4 rounded-full font-medium text-lg hover:bg-primary transition-colors hover:shadow-lg mb-4"
              >
                Book Now
              </Link>
              
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="w-4 h-4" /> Secure payment via escrow
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
